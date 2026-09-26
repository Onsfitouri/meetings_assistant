'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';
import {
  Users, Building2, UsersRound, Briefcase,
  Calendar, Settings, ArrowRight, TrendingUp,
} from 'lucide-react';

const statCards = [
  { key: 'users',    label: 'Utilisateurs',  href: '/admin/users',       icon: Users,      gradient: 'linear-gradient(135deg,#6366f1,#4f46e5)', shadow: 'rgba(99,102,241,0.35)' },
  { key: 'depts',    label: 'Départements',  href: '/admin/departments',  icon: Building2,  gradient: 'linear-gradient(135deg,#0ea5e9,#0284c7)', shadow: 'rgba(14,165,233,0.35)' },
  { key: 'teams',    label: 'Équipes',       href: '/admin/teams',        icon: UsersRound, gradient: 'linear-gradient(135deg,#10b981,#059669)', shadow: 'rgba(16,185,129,0.35)' },
  { key: 'clients',  label: 'Clients',       href: '/admin/clients',      icon: Briefcase,  gradient: 'linear-gradient(135deg,#f59e0b,#d97706)', shadow: 'rgba(245,158,11,0.35)' },
  { key: 'meetings', label: 'Réunions',      href: '/admin/meetings',     icon: Calendar,   gradient: 'linear-gradient(135deg,#ef4444,#dc2626)', shadow: 'rgba(239,68,68,0.35)' },
  { key: 'settings', label: 'Paramètres',    href: '/admin/settings',     icon: Settings,   gradient: 'linear-gradient(135deg,#8b5cf6,#7c3aed)', shadow: 'rgba(139,92,246,0.35)' },
];

const quickActions = [
  { label: 'Nouvel utilisateur',   href: '/admin/users',       color: '#6366f1' },
  { label: 'Nouveau département',  href: '/admin/departments',  color: '#0ea5e9' },
  { label: 'Nouvelle équipe',      href: '/admin/teams',        color: '#10b981' },
  { label: 'Nouveau client',       href: '/admin/clients',      color: '#f59e0b' },
];

export default function AdminDashboard() {
  const [stats, setStats] = useState<Record<string,number>>({ users:0, teams:0, depts:0, meetings:0, settings:0, clients:0 });

  useEffect(() => {
    // Les endpoints paginés retournent { data: [], total } — on extrait .data ou .total selon besoin
    const arr = (r: { data: unknown }) => {
      const d = r.data as { data?: unknown[]; total?: number } | unknown[];
      return Array.isArray(d) ? d : ((d as { data?: unknown[] }).data ?? []);
    };
    api.get('/users?limit=1000').then(r   => setStats(s => ({ ...s, users:    arr(r).length }))).catch(()=>{});
    api.get('/departments').then(r        => setStats(s => ({ ...s, depts:    arr(r).length }))).catch(()=>{});
    api.get('/teams').then(r              => setStats(s => ({ ...s, teams:    arr(r).length }))).catch(()=>{});
    api.get('/meetings?limit=1000').then(r=> setStats(s => ({ ...s, meetings: arr(r).length }))).catch(()=>{});
    api.get('/settings').then(r           => setStats(s => ({ ...s, settings: arr(r).length }))).catch(()=>{});
    api.get('/clients').then(r            => setStats(s => ({ ...s, clients:  arr(r).length }))).catch(()=>{});
  }, []);

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        .au { animation: fadeUp 0.45s ease both; }
        .stat-card { transition: transform 0.2s ease, box-shadow 0.2s ease; cursor: pointer; text-decoration: none; display:block; }
        .stat-card:hover { transform: translateY(-4px); }
        .qa-btn { transition: opacity 0.15s, transform 0.15s; text-decoration:none; display:inline-flex; align-items:center; gap:6px; }
        .qa-btn:hover { opacity:0.88; transform:translateY(-1px); }
      `}</style>

      <div style={{ padding: '36px 40px', maxWidth: 1200 }}>

        {/* Header */}
        <div className="au" style={{ marginBottom: 36 }}>
          <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:6 }}>
            <div style={{ width:4, height:28, borderRadius:4, background:'linear-gradient(180deg,#6366f1,#8b5cf6)' }} />
            <h1 style={{ margin:0, fontSize:26, fontWeight:800, color:'#0f172a', letterSpacing:'-0.5px' }}>
              Backoffice Administration
            </h1>
          </div>
          <p style={{ margin:'0 0 0 16px', fontSize:14, color:'#64748b' }}>
            Vue d'ensemble de toutes les ressources de la plateforme
          </p>
        </div>

        {/* Stat cards grid */}
        <div className="au" style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(220px,1fr))', gap:20, marginBottom:32, animationDelay:'0.06s' }}>
          {statCards.map(({ key, label, href, icon: Icon, gradient, shadow }) => (
            <Link key={key} href={href} className="stat-card" style={{
              borderRadius:18,
              background:'#fff',
              boxShadow: `0 4px 20px ${shadow.replace('0.35','0.12')}`,
              overflow:'hidden',
              border:'1px solid rgba(0,0,0,0.05)',
            }}>
              {/* Colored top bar */}
              <div style={{ height:4, background:gradient }} />
              <div style={{ padding:'20px 22px 22px' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16 }}>
                  <div style={{
                    width:44, height:44, borderRadius:12,
                    background:gradient,
                    display:'flex', alignItems:'center', justifyContent:'center',
                    boxShadow:`0 4px 12px ${shadow}`,
                  }}>
                    <Icon size={20} color="#fff" />
                  </div>
                  <TrendingUp size={14} color="#94a3b8" />
                </div>
                <p style={{ margin:0, fontSize:36, fontWeight:800, color:'#0f172a', lineHeight:1 }}>
                  {stats[key]}
                </p>
                <p style={{ margin:'6px 0 0', fontSize:13, color:'#64748b', fontWeight:500 }}>{label}</p>
                <div style={{ display:'flex', alignItems:'center', gap:4, marginTop:14, color:'#6366f1', fontSize:12, fontWeight:600 }}>
                  Gérer <ArrowRight size={12} />
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* Quick actions */}
        <div className="au" style={{ animationDelay:'0.12s', background:'#fff', borderRadius:20, padding:'28px 32px', boxShadow:'0 2px 16px rgba(0,0,0,0.06)', border:'1px solid rgba(0,0,0,0.05)' }}>
          <h2 style={{ margin:'0 0 20px', fontSize:16, fontWeight:700, color:'#0f172a' }}>
            Actions rapides
          </h2>
          <div style={{ display:'flex', flexWrap:'wrap', gap:12 }}>
            {quickActions.map(({ label, href, color }) => (
              <Link key={href} href={href} className="qa-btn" style={{
                padding:'10px 20px',
                borderRadius:10,
                fontSize:13.5, fontWeight:600,
                color:'#fff',
                background:color,
                boxShadow:`0 4px 14px ${color}44`,
                border:'none',
              }}>
                {label} <ArrowRight size={13} />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}