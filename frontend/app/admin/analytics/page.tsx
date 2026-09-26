'use client';

import { useEffect, useState, useCallback } from 'react';
import api from '@/lib/api';
import { Download, RefreshCw, Users, Calendar, Clock, TrendingUp, CheckCircle2, XCircle, Filter } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Analytics {
  kpi: {
    totalMeetings: number;
    processedMeetings: number;
    cancelledMeetings: number;
    aiAnalysisRate: number;
    totalRecordingsDuration: string;
    totalActiveUsers: number;
    totalUsers: number;
  };
  meetingsByMonth: { month: string; count: number }[];
  meetingsByPlatform: { platform: string; count: number }[];
  meetingsByStatus: { status: string; count: number }[];
  topTeams: { name: string; count: number }[];
  topOrganizers: { name: string; email: string; count: number }[];
  userAccessHistory: { name: string; accessCount: number; lastSeen: string | null }[];
  recentMeetings: {
    id: string; title: string; platform: string; status: string;
    team: string; organizer: string; createdAt: string; startTime: string;
  }[];
}
interface Team { id: string; name: string; }

const PLATFORM_COLORS: Record<string, string> = {
  jitsi: '#6366f1', teams: '#0078d4', zoom: '#2d8cff',
  google_meet: '#34a853', other: '#94a3b8',
};
const PLATFORM_LABELS: Record<string, string> = {
  jitsi: 'Jitsi', teams: 'Teams', zoom: 'Zoom',
  google_meet: 'Google Meet', other: 'Autre',
};
const STATUS_COLORS: Record<string, string> = {
  scheduled: '#6366f1', in_progress: '#f59e0b',
  processed: '#10b981', cancelled: '#ef4444',
};
const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Planifiées', in_progress: 'En cours',
  processed: 'Traitées', cancelled: 'Annulées',
};
const MONTH_LABELS = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
const fmt = (d: string) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ─── SVG Bar Chart (fixed: label always visible) ─────────────────────────────
function BarChart({ data, color = '#6366f1', height = 160 }: {
  data: { label: string; value: number }[];
  color?: string; height?: number;
}) {
  const max = Math.max(...data.map(d => d.value), 1);
  const PAD_TOP = 26; // reserve space above tallest bar for labels
  const totalH = height + PAD_TOP;
  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${Math.max(data.length * 42, 400)} ${totalH + 30}`} style={{ width: '100%', display: 'block' }}>
        {data.map((d, i) => {
          const barH = Math.max((d.value / max) * height, d.value > 0 ? 4 : 0);
          const x = i * 42 + 5;
          const barTop = PAD_TOP + (height - barH); // Y position of bar top
          // Put label INSIDE bar (white) if bar is very tall, else ABOVE bar
          const labelInside = barH > 28;
          return (
            <g key={i}>
              <rect x={x} y={PAD_TOP + height} width={32} height={0} fill={color} rx={5} opacity={0}>
                <animate attributeName="height" from="0" to={String(barH)} dur="0.5s" begin={`${i * 0.04}s`} fill="freeze" />
                <animate attributeName="y" from={String(PAD_TOP + height)} to={String(barTop)} dur="0.5s" begin={`${i * 0.04}s`} fill="freeze" />
                <animate attributeName="opacity" from="0" to="0.88" dur="0.3s" begin={`${i * 0.04}s`} fill="freeze" />
              </rect>
              {d.value > 0 && (
                <text
                  x={x + 16}
                  y={labelInside ? barTop + 14 : barTop - 6}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={600}
                  fill={labelInside ? '#fff' : '#475569'}
                >{d.value}</text>
              )}
              <text x={x + 16} y={totalH + 16} textAnchor="middle" fontSize={8} fill="#94a3b8">{d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ─── SVG Donut Chart (interactive: click to filter) ───────────────────────────
function DonutChart({ data, selectedKey, onSelect }: {
  data: { label: string; value: number; color: string; key?: string }[];
  selectedKey?: string;
  onSelect?: (key: string | null) => void;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <p style={{ textAlign: 'center', color: '#94a3b8', padding: 32, fontSize: 13 }}>Aucune donnée</p>;
  const R = 70, cx = 100, cy = 100, strokeW = 32;
  const circumference = 2 * Math.PI * R;
  let offset = 0;
  const segments = data.map(d => {
    const pct = d.value / total;
    const seg = { ...d, pct, dash: pct * circumference, offset };
    offset += pct * circumference;
    return seg;
  });
  const hasSelection = !!selectedKey;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg viewBox="0 0 200 200" style={{ width: 150, height: 150, flexShrink: 0 }}>
        {segments.map((s, i) => {
          const isSelected = selectedKey === (s.key ?? s.label);
          const dimmed = hasSelection && !isSelected;
          return (
            <circle
              key={i} cx={cx} cy={cy}
              r={isSelected ? R + 4 : R}
              fill="none"
              stroke={s.color}
              strokeWidth={isSelected ? strokeW + 4 : strokeW}
              strokeDasharray={`${s.dash} ${circumference}`}
              strokeDashoffset={-s.offset + circumference / 4}
              opacity={dimmed ? 0.25 : 1}
              style={{ cursor: onSelect ? 'pointer' : 'default', transition: 'opacity 0.25s, r 0.2s, stroke-width 0.2s' }}
              onClick={() => onSelect?.(isSelected ? null : (s.key ?? s.label))}
            />
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" fontSize={20} fontWeight={800} fill="#0f172a">
          {hasSelection ? segments.find(s => (s.key ?? s.label) === selectedKey)?.value ?? total : total}
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize={9} fill="#64748b">
          {hasSelection ? selectedKey : 'total'}
        </text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        {segments.map((s, i) => {
          const isSelected = selectedKey === (s.key ?? s.label);
          const dimmed = hasSelection && !isSelected;
          return (
            <div key={i}
              onClick={() => onSelect?.(isSelected ? null : (s.key ?? s.label))}
              style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12,
                opacity: dimmed ? 0.35 : 1, transition: 'opacity 0.2s',
                cursor: onSelect ? 'pointer' : 'default',
                padding: '4px 8px', borderRadius: 8,
                background: isSelected ? `${s.color}15` : 'transparent',
                border: isSelected ? `1.5px solid ${s.color}40` : '1.5px solid transparent',
              }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 3, background: s.color, flexShrink: 0 }} />
              <span style={{ color: '#334155', flex: 1, fontWeight: isSelected ? 700 : 400 }}>{s.label}</span>
              <span style={{ color: s.color, fontWeight: 700 }}>{s.value}</span>
              <span style={{ color: '#94a3b8', fontSize: 11 }}>({Math.round(s.pct * 100)}%)</span>
              {isSelected && <span style={{ fontSize: 10, color: s.color, fontWeight: 700 }}>✕</span>}
            </div>
          );
        })}
        {hasSelection && (
          <button onClick={() => onSelect?.(null)} style={{
            marginTop: 4, padding: '4px 10px', borderRadius: 8,
            border: '1px solid #e2e8f0', background: '#f8fafc',
            fontSize: 11, color: '#64748b', cursor: 'pointer', fontWeight: 600,
          }}>Tout afficher</button>
        )}
      </div>
    </div>
  );
}

// ─── Horizontal Bar ───────────────────────────────────────────────────────────
function HBar({ data, color }: { data: { label: string; value: number }[]; color: string }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {data.map((d, i) => (
        <div key={i}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 12.5 }}>
            <span style={{ color: '#334155', fontWeight: 500, maxWidth: '75%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.label}</span>
            <span style={{ color: '#64748b', fontWeight: 700 }}>{d.value}</span>
          </div>
          <div style={{ height: 8, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ height: '100%', background: color, borderRadius: 4, width: `${(d.value / max) * 100}%`, transition: 'width 0.6s ease' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, icon: Icon, gradient, shadow, sub }: {
  label: string; value: string | number; icon: any;
  gradient: string; shadow: string; sub?: string;
}) {
  return (
    <div style={{
      background: '#fff', borderRadius: 18, padding: '22px 24px',
      boxShadow: `0 4px 24px ${shadow}`, border: '1px solid rgba(0,0,0,0.05)',
      transition: 'transform 0.2s, box-shadow 0.2s',
    }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-3px)'; (e.currentTarget as HTMLElement).style.boxShadow = `0 8px 32px ${shadow}`; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLElement).style.boxShadow = `0 4px 24px ${shadow}`; }}
    >
      <div style={{ width: 46, height: 46, borderRadius: 14, background: gradient, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 6px 16px ${shadow}`, marginBottom: 16 }}>
        <Icon size={22} color="#fff" />
      </div>
      <p style={{ margin: 0, fontSize: 34, fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{value}</p>
      <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b', fontWeight: 500 }}>{label}</p>
      {sub && <p style={{ margin: '4px 0 0', fontSize: 11.5, color: '#94a3b8' }}>{sub}</p>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', borderRadius: 20, padding: '24px 28px', boxShadow: '0 2px 16px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.05)' }}>
      <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{title}</h3>
      {children}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function AdminAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<Team[]>([]);
  const [filters, setFilters] = useState({ teamId: '', platform: '', from: '', to: '' });
  const [exporting, setExporting] = useState(false);
  // Interactive donut filters (client-side)
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.teamId) params.append('teamId', filters.teamId);
      if (filters.platform) params.append('platform', filters.platform);
      if (filters.from) params.append('from', filters.from);
      if (filters.to) params.append('to', filters.to);
      const r = await api.get(`/meetings/admin/analytics?${params.toString()}`);
      setData(r.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { api.get('/teams').then(r => setTeams(r.data)).catch(() => {}); }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (filters.teamId) params.append('teamId', filters.teamId);
      if (filters.platform) params.append('platform', filters.platform);
      if (filters.from) params.append('from', filters.from);
      if (filters.to) params.append('to', filters.to);
      const token = localStorage.getItem('token');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
      const res = await fetch(`${apiUrl}/meetings/admin/export-csv?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reunions-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { console.error(e); }
    finally { setExporting(false); }
  };

  const sel: React.CSSProperties = {
    padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10,
    fontSize: 13, color: '#1e293b', background: '#f8fafc', outline: 'none', cursor: 'pointer',
  };

  const monthBarData = (data?.meetingsByMonth || []).map(d => ({
    label: MONTH_LABELS[parseInt(d.month.split('-')[1]) - 1] || d.month,
    value: d.count,
  }));
  const platDonut = (data?.meetingsByPlatform || []).map(d => ({
    label: PLATFORM_LABELS[d.platform] || d.platform,
    key: d.platform,
    value: d.count,
    color: PLATFORM_COLORS[d.platform] || '#94a3b8',
  }));
  const statDonut = (data?.meetingsByStatus || []).map(d => ({
    label: STATUS_LABELS[d.status] || d.status,
    key: d.status,
    value: d.count,
    color: STATUS_COLORS[d.status] || '#94a3b8',
  }));

  // Filtered recent meetings (client-side status filter from donut click)
  const filteredRecentMeetings = (data?.recentMeetings || []).filter(m =>
    !selectedStatus || m.status === selectedStatus
  );

  // Platform donut click → triggers API refetch via filters.platform
  const handlePlatformSelect = (key: string | null) => {
    setFilters(f => ({ ...f, platform: key ?? '' }));
  };

  return (
    <>
      <style>{`
        @keyframes fadeUp { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
        @keyframes spin { to { transform:rotate(360deg); } }
        .au { animation: fadeUp 0.4s ease both; }
      `}</style>

      <div style={{ padding: '36px 40px', maxWidth: 1400 }}>

        {/* Header */}
        <div className="au" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <div style={{ width: 4, height: 28, borderRadius: 4, background: 'linear-gradient(180deg,#6366f1,#8b5cf6)' }} />
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}>Analytics Globaux</h1>
            </div>
            <p style={{ margin: '0 0 0 16px', fontSize: 14, color: '#64748b' }}>Vue analytique complète de la plateforme — réunions, accès utilisateurs, plateformes</p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={fetchData} disabled={loading} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px',
              borderRadius: 10, border: '1.5px solid #e2e8f0', background: '#fff',
              fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer', transition: 'all 0.15s',
            }}>
              <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
              Actualiser
            </button>
            <button onClick={handleExport} disabled={exporting} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px',
              borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#10b981,#059669)',
              fontSize: 13, fontWeight: 600, color: '#fff', cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(16,185,129,0.3)', transition: 'opacity 0.15s',
            }}>
              <Download size={14} />
              {exporting ? 'Export...' : 'Export CSV'}
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="au" style={{
          background: '#fff', borderRadius: 16, padding: '18px 24px', marginBottom: 28,
          boxShadow: '0 2px 12px rgba(0,0,0,0.05)', border: '1px solid rgba(0,0,0,0.05)',
          display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', animationDelay: '0.05s',
        }}>
          <Filter size={16} color="#94a3b8" />
          <select value={filters.teamId} onChange={e => setFilters(f => ({ ...f, teamId: e.target.value }))} style={sel}>
            <option value="">Toutes les équipes</option>
            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select value={filters.platform} onChange={e => setFilters(f => ({ ...f, platform: e.target.value }))} style={sel}>
            <option value="">Toutes plateformes</option>
            {Object.entries(PLATFORM_LABELS).map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
          </select>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#94a3b8' }}>Du</span>
            <input type="date" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} style={sel} />
            <span style={{ fontSize: 12, color: '#94a3b8' }}>au</span>
            <input type="date" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} style={sel} />
          </div>
          {(filters.teamId || filters.platform || filters.from || filters.to) && (
            <button onClick={() => setFilters({ teamId: '', platform: '', from: '', to: '' })} style={{
              padding: '7px 14px', borderRadius: 8, border: '1px solid #fecaca',
              background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer',
            }}>
              Réinitialiser
            </button>
          )}
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: '80px 0', color: '#94a3b8', fontSize: 14 }}>
            <RefreshCw size={32} style={{ animation: 'spin 1s linear infinite', marginBottom: 16, opacity: 0.5 }} />
            <p style={{ margin: 0 }}>Chargement des analytics...</p>
          </div>
        )}

        {!loading && data && (
          <>
            {/* KPIs */}
            <div className="au" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 18, marginBottom: 28, animationDelay: '0.1s' }}>
              <KpiCard label="Réunions totales" value={data.kpi.totalMeetings} icon={Calendar}
                gradient="linear-gradient(135deg,#6366f1,#4f46e5)" shadow="rgba(99,102,241,0.2)" />
              <KpiCard label="Analyses IA" value={data.kpi.processedMeetings} icon={CheckCircle2}
                gradient="linear-gradient(135deg,#10b981,#059669)" shadow="rgba(16,185,129,0.2)"
                sub={`Taux : ${data.kpi.aiAnalysisRate}%`} />
              <KpiCard label="Annulées" value={data.kpi.cancelledMeetings} icon={XCircle}
                gradient="linear-gradient(135deg,#ef4444,#dc2626)" shadow="rgba(239,68,68,0.2)" />
              <KpiCard label="Durée enregistrements" value={data.kpi.totalRecordingsDuration} icon={Clock}
                gradient="linear-gradient(135deg,#f59e0b,#d97706)" shadow="rgba(245,158,11,0.2)" />
              <KpiCard label="Utilisateurs actifs" value={`${data.kpi.totalActiveUsers} / ${data.kpi.totalUsers}`} icon={Users}
                gradient="linear-gradient(135deg,#0ea5e9,#0284c7)" shadow="rgba(14,165,233,0.2)" />
              <KpiCard label="Taux analyse IA" value={`${data.kpi.aiAnalysisRate}%`} icon={TrendingUp}
                gradient="linear-gradient(135deg,#8b5cf6,#7c3aed)" shadow="rgba(139,92,246,0.2)" />
            </div>

            {/* Row 1 : barres mensuelles + donut plateforme */}
            <div className="au" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 20, animationDelay: '0.15s' }}>
              <Card title="📈 Activité mensuelle (12 mois)">
                <BarChart data={monthBarData} color="#6366f1" height={160} />
              </Card>
              <Card title={`🌐 Répartition par plateforme${filters.platform ? ` — ${PLATFORM_LABELS[filters.platform]}` : ''}`}>
                <DonutChart
                  data={platDonut}
                  selectedKey={filters.platform || undefined}
                  onSelect={handlePlatformSelect}
                />
                {filters.platform && (
                  <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#6366f1', fontWeight: 600 }}>
                    🔍 Données filtrées sur <strong>{PLATFORM_LABELS[filters.platform]}</strong> — cliquez à nouveau pour réinitialiser
                  </p>
                )}
              </Card>
            </div>

            {/* Row 2 : statuts + top équipes + top organisateurs */}
            <div className="au" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20, marginBottom: 20, animationDelay: '0.2s' }}>
              <Card title={`📊 Statuts des réunions${selectedStatus ? ` — ${STATUS_LABELS[selectedStatus]}` : ''}`}>
                <DonutChart
                  data={statDonut}
                  selectedKey={selectedStatus ?? undefined}
                  onSelect={k => { setSelectedStatus(k); }}
                />
                {selectedStatus && (
                  <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#94a3b8' }}>
                    Le tableau "Dernières réunions" est filtré sur ce statut
                  </p>
                )}
              </Card>
              <Card title="🏆 Top équipes actives">
                {data.topTeams.length > 0
                  ? <HBar data={data.topTeams.map(t => ({ label: t.name, value: t.count }))} color="#6366f1" />
                  : <p style={{ color: '#94a3b8', fontSize: 13 }}>Aucune donnée</p>}
              </Card>
              <Card title="👑 Top organisateurs">
                {data.topOrganizers.length > 0
                  ? <HBar data={data.topOrganizers.map(o => ({ label: o.name, value: o.count }))} color="#10b981" />
                  : <p style={{ color: '#94a3b8', fontSize: 13 }}>Aucune donnée</p>}
              </Card>
            </div>

            {/* Historique d'accès utilisateurs */}
            <div className="au" style={{ marginBottom: 20, animationDelay: '0.25s' }}>
              <Card title="👥 Historique d'accès des utilisateurs aux réunions">
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        {['#', 'Utilisateur', 'Réunions participées', 'Dernière activité'].map(h => (
                          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', color: '#64748b', fontWeight: 600, borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(data.userAccessHistory || []).map((u, i) => {
                        const maxAcc = Math.max(...(data.userAccessHistory || []).map(x => x.accessCount), 1);
                        return (
                          <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}
                            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = '#f8fafc'}
                            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = ''}
                          >
                            <td style={{ padding: '12px 14px', color: '#94a3b8', fontWeight: 600, width: 36 }}>{i + 1}</td>
                            <td style={{ padding: '12px 14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                  width: 34, height: 34, borderRadius: '50%',
                                  background: `hsl(${(i * 47) % 360}, 55%, 55%)`,
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  color: '#fff', fontSize: 12, fontWeight: 700, flexShrink: 0,
                                }}>
                                  {u.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || '?'}
                                </div>
                                <span style={{ fontWeight: 500, color: '#1e293b' }}>{u.name}</span>
                              </div>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ height: 8, background: '#f1f5f9', borderRadius: 4, flex: 1, maxWidth: 140, overflow: 'hidden' }}>
                                  <div style={{ height: '100%', background: 'linear-gradient(90deg,#6366f1,#8b5cf6)', borderRadius: 4, width: `${(u.accessCount / maxAcc) * 100}%`, transition: 'width 0.5s ease' }} />
                                </div>
                                <span style={{ fontWeight: 700, color: '#6366f1', minWidth: 24 }}>{u.accessCount}</span>
                              </div>
                            </td>
                            <td style={{ padding: '12px 14px', color: '#64748b' }}>
                              {u.lastSeen ? fmt(u.lastSeen) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {(!data.userAccessHistory || data.userAccessHistory.length === 0) && (
                    <p style={{ textAlign: 'center', color: '#94a3b8', padding: '24px 0', fontSize: 13 }}>Aucune donnée d'accès disponible</p>
                  )}
                </div>
              </Card>
            </div>

            {/* Dernières réunions — filtrées par statut si sélectionné dans le donut */}
            <div className="au" style={{ animationDelay: '0.3s' }}>
              <Card title={`🕒 Dernières réunions${selectedStatus ? ` — ${STATUS_LABELS[selectedStatus]}` : ''}`}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        {['Titre', 'Plateforme', 'Équipe', 'Organisateur', 'Statut', 'Date'].map(h => (
                          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', color: '#64748b', fontWeight: 600, borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecentMeetings.map((m) => (
                        <tr key={m.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}
                          onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = '#f8fafc'}
                          onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = ''}
                        >
                          <td style={{ padding: '12px 14px', fontWeight: 500, color: '#1e293b', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ padding: '3px 10px', borderRadius: 20, background: `${PLATFORM_COLORS[m.platform] || '#94a3b8'}20`, color: PLATFORM_COLORS[m.platform] || '#64748b', fontWeight: 600, fontSize: 11.5 }}>
                              {PLATFORM_LABELS[m.platform] || m.platform}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: '#64748b' }}>{m.team}</td>
                          <td style={{ padding: '12px 14px', color: '#64748b' }}>{m.organizer}</td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ padding: '3px 10px', borderRadius: 20, background: `${STATUS_COLORS[m.status] || '#94a3b8'}20`, color: STATUS_COLORS[m.status] || '#64748b', fontWeight: 600, fontSize: 11.5 }}>
                              {STATUS_LABELS[m.status] || m.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: '#64748b', whiteSpace: 'nowrap' }}>{fmt(m.createdAt)}</td>
                        </tr>
                      ))}
                      {filteredRecentMeetings.length === 0 && (
                        <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>Aucune réunion pour ce statut.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </>
  );
}
