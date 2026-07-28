'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useNotificationsSSE, AppNotification } from '@/lib/useNotificationsSSE';
import api from '@/lib/api';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Settings,
  LogOut,
  FileText,
  StickyNote,
  User,
  Sparkles,
  Bell,
  Puzzle,
  Video,
  BarChart3,
  X,
  CheckCircle,
  Clock,
  FlaskConical,
} from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';

const navItems = [
  { name: 'Tableau de bord',  href: '/dashboard',               icon: LayoutDashboard },
  { name: 'Analytics',        href: '/dashboard/analytics',      icon: BarChart3 },
  { name: 'Évaluation IA',    href: '/dashboard/scoring',        icon: FlaskConical },
  { name: 'Assistant AI',     href: '/dashboard/assistant',      icon: Sparkles },
  { name: 'Réunions',         href: '/dashboard/meetings',       icon: Video },
  { name: 'Calendrier',       href: '/dashboard/calendar',       icon: Calendar },
  { name: 'Notes',            href: '/dashboard/notes',          icon: StickyNote },
  { name: 'Notifications',    href: '/dashboard/notifications',  icon: Bell },
  { name: 'Équipes',          href: '/dashboard/teams',          icon: Users },
  { name: 'Rapports',         href: '/dashboard/reports',        icon: FileText },
  { name: 'Paramètres',       href: '/dashboard/settings',       icon: Settings },
  { name: 'Mon Profil',       href: '/dashboard/profile',        icon: User },
  { name: 'Integrations',     href: '/dashboard/integrations',   icon: Puzzle },
];

// ─── Toast component ──────────────────────────────────────────────────────────
interface ToastProps {
  notification: AppNotification;
  onClose: () => void;
}

function NotificationToast({ notification, onClose }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [onClose]);

  const Icon = notification.type === 'meeting_reminder'  ? Clock
             : notification.type === 'meeting_scheduled' ? Calendar
             : notification.type === 'meeting_transcribed' ? Video
             : CheckCircle;

  const color = notification.type === 'meeting_reminder'    ? '#ef4444'
              : notification.type === 'meeting_scheduled'   ? '#8b5cf6'
              : notification.type === 'meeting_transcribed' ? '#0ea5e9'
              : '#10b981';

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 12,
      background: '#1e293b',
      border: `1px solid ${color}40`,
      borderLeft: `4px solid ${color}`,
      borderRadius: 12,
      padding: '14px 16px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
      animation: 'slideInToast 0.3s ease',
      minWidth: 300, maxWidth: 380,
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
        background: `${color}20`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={18} color={color} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#f1f5f9', lineHeight: 1.3 }}>
          {notification.title}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#94a3b8', lineHeight: 1.4 }}>
          {notification.message}
        </p>
      </div>
      <button onClick={onClose} style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: '#475569', padding: 2, flexShrink: 0,
        display: 'flex', alignItems: 'center',
      }}>
        <X size={14} />
      </button>
    </div>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, token } = useAuth();
  const isAuthenticated = !!user && !!token;
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<AppNotification[]>([]);

  // ── Chargement initial du compteur de non-lus ─────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    api.get('/notifications')
      .then(res => {
        const unread = res.data.filter((n: AppNotification) => !n.isRead).length;
        setUnreadCount(unread);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  // ── Callback SSE : nouvelle notification reçue ────────────────────────────
  const handleNewNotification = useCallback((notif: AppNotification) => {
    // Incrémenter le badge
    setUnreadCount(prev => prev + 1);

    // Afficher le toast
    setToasts(prev => [...prev, notif]);

    // Son de notification si supporté
    if (typeof window !== 'undefined' && 'Notification' in window &&
        window.Notification.permission === 'granted') {
      new window.Notification(notif.title, {
        body: notif.message,
        icon: '/favicon.ico',
      });
    }
  }, []);

  // ── Connexion SSE (remplace le polling) ───────────────────────────────────
  useNotificationsSSE({
    onNewNotification: handleNewNotification,
    enabled: isAuthenticated,
  });

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <>
      <style>{`
        @keyframes slideInToast {
          from { opacity: 0; transform: translateX(100%); }
          to   { opacity: 1; transform: translateX(0); }
        }
      `}</style>

      {/* ── Toast container ── */}
      <div style={{
        position: 'fixed', bottom: 24, right: 24,
        display: 'flex', flexDirection: 'column', gap: 10,
        zIndex: 9999,
      }}>
        {toasts.map(t => (
          <NotificationToast
            key={t.id}
            notification={t}
            onClose={() => removeToast(t.id)}
          />
        ))}
      </div>

      <div style={{ display: 'flex', height: '100vh', background: 'var(--bg-page)' }}>
        {/* Sidebar — always dark blue, never changes */}
        <aside style={{
          width: 256,
          minWidth: 256,
          background: 'linear-gradient(180deg, #0f172a 0%, #0c1426 100%)',
          borderRight: '1px solid #1e3a5f',
          display: 'flex',
          flexDirection: 'column',
          color: '#f1f5f9',
          boxShadow: '4px 0 24px rgba(0,0,0,0.4)',
        }}>
          <div style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #1e3a5f', background: 'rgba(59,130,246,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'linear-gradient(135deg, #3b82f6, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(59,130,246,0.4)', fontSize: 16 }}>🧠</div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, background: 'linear-gradient(135deg, #60a5fa, #818cf8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: '-0.02em' }}>MeetMind</h1>
            </div>
          </div>

          <nav style={{ flex: 1, padding: '12px 12px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '9px 14px', borderRadius: 10,
                    textDecoration: 'none',
                    fontSize: 13.5, fontWeight: isActive ? 600 : 400,
                    background: isActive
                      ? 'linear-gradient(135deg, rgba(59,130,246,0.3), rgba(99,102,241,0.2))'
                      : 'transparent',
                    color: isActive ? '#93c5fd' : '#94a3b8',
                    borderLeft: isActive ? '3px solid #3b82f6' : '3px solid transparent',
                    transition: 'all 0.15s ease',
                    position: 'relative',
                  }}
                  onMouseEnter={e => {
                    if (!isActive) {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
                      e.currentTarget.style.color = '#e2e8f0';
                    }
                  }}
                  onMouseLeave={e => {
                    if (!isActive) {
                      e.currentTarget.style.background = 'transparent';
                      e.currentTarget.style.color = '#94a3b8';
                    }
                  }}
                >
                  <item.icon style={{ width: 18, height: 18, flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{item.name}</span>

                  {item.name === 'Notifications' && unreadCount > 0 && (
                    <span style={{
                      minWidth: 20, height: 20, borderRadius: 10, padding: '0 6px',
                      background: '#ef4444', color: '#fff',
                      fontSize: 11, fontWeight: 700,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User Profile */}
          <div style={{ padding: '12px 16px', borderTop: '1px solid #1e3a5f' }}>
            <Link
              href="/dashboard/profile"
              style={{
                display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10,
                padding: '8px 10px', borderRadius: 10, textDecoration: 'none',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
            >
              <div style={{
                width: 38, height: 38, borderRadius: '50%',
                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: 13, color: '#fff', flexShrink: 0,
                boxShadow: '0 4px 12px rgba(99,102,241,0.4)',
              }}>
                {user?.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || 'U'}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#f1f5f9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</p>
                <p style={{ margin: 0, fontSize: 11, color: '#64748b', textTransform: 'capitalize' }}>{user?.role}</p>
              </div>
              <User style={{ width: 14, height: 14, color: '#475569', flexShrink: 0 }} />
            </Link>
            <button
              onClick={() => logout()}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: 8, padding: '9px 16px', borderRadius: 10, fontSize: 13,
                background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)',
                color: '#f87171', cursor: 'pointer', transition: 'all 0.15s ease',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; e.currentTarget.style.color = '#f87171'; }}
            >
              <LogOut style={{ width: 14, height: 14 }} />
              Déconnexion
            </button>
          </div>
        </aside>

        {/* Main Content — always dark */}
        <main style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-page)', minHeight: '100vh' }}>
          {children}
        </main>
      </div>
    </>
  );
}
