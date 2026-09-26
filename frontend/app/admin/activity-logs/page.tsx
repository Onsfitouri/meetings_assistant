'use client';

import { useEffect, useState, useCallback } from 'react';
import api from '@/lib/api';
import {
  Activity, LogIn, Video, Users, Settings,
  AlertTriangle, Download, Search, CheckCircle,
  XCircle, AlertCircle, RefreshCw,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
type Category = 'all' | 'login' | 'meeting' | 'user' | 'settings' | 'error';
type Status = 'success' | 'warning' | 'error';

interface ActivityLogEntry {
  id: string;
  action: string;
  description: string;
  details?: string;
  category: 'login' | 'meeting' | 'user' | 'settings' | 'error';
  status: Status;
  userName?: string;
  userEmail?: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

interface Stats {
  eventsToday: number;
  logins: number;
  meetingsCreated: number;
  alerts: number;
}

// ─── Config ───────────────────────────────────────────────────────────────────
const CATEGORIES: { key: Category; label: string; icon: React.ElementType }[] = [
  { key: 'all',      label: 'Tous les logs',  icon: Activity },
  { key: 'login',    label: 'Connexions',      icon: LogIn },
  { key: 'meeting',  label: 'Réunions',        icon: Video },
  { key: 'user',     label: 'Utilisateurs',    icon: Users },
  { key: 'settings', label: 'Paramètres',      icon: Settings },
  { key: 'error',    label: 'Échecs',          icon: AlertTriangle },
];

const CATEGORY_ICON: Record<string, React.ElementType> = {
  login: LogIn, meeting: Video, user: Users, settings: Settings, error: AlertTriangle,
};

const CATEGORY_COLOR: Record<string, string> = {
  login:    '#6366f1',
  meeting:  '#0ea5e9',
  user:     '#10b981',
  settings: '#f59e0b',
  error:    '#ef4444',
};

const STATUS_CONFIG: Record<Status, { label: string; color: string; bg: string; icon: React.ElementType }> = {
  success: { label: 'Succès',     color: '#16a34a', bg: 'rgba(22,163,74,0.12)',   icon: CheckCircle },
  warning: { label: 'Attention',  color: '#d97706', bg: 'rgba(217,119,6,0.12)',   icon: AlertCircle },
  error:   { label: 'Erreur',     color: '#dc2626', bg: 'rgba(220,38,38,0.12)',   icon: XCircle },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function ActivityLogsPage() {
  const [logs, setLogs]           = useState<ActivityLogEntry[]>([]);
  const [total, setTotal]         = useState(0);
  const [stats, setStats]         = useState<Stats>({ eventsToday: 0, logins: 0, meetingsCreated: 0, alerts: 0 });
  const [category, setCategory]   = useState<Category>('all');
  const [search, setSearch]       = useState('');
  const [loading, setLoading]     = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchLogs = useCallback(async (cat: Category, q: string) => {
    setLoading(true);
    try {
      const params: Record<string, string> = { limit: '100' };
      if (cat !== 'all') params.category = cat;
      if (q)             params.search   = q;
      const res = await api.get('/activity-logs', { params });
      setLogs(res.data.data ?? []);
      setTotal(res.data.total ?? 0);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await api.get('/activity-logs/stats', { params: { timezone } });
      setStats(res.data);
      setStatsError(false);
    } catch {
      setStatsError(true);
    }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  useEffect(() => {
    const t = setTimeout(() => fetchLogs(category, search), 300);
    return () => clearTimeout(t);
  }, [category, search, fetchLogs]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchLogs(category, search), fetchStats()]);
    setRefreshing(false);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.get('/activity-logs/export', { responseType: 'blob' });
      const url  = URL.createObjectURL(new Blob([res.data]));
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `activity-logs-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  // counts per category for badges
  const countMap = CATEGORIES.reduce<Record<string, number>>((acc, c) => {
    acc[c.key] = c.key === 'all' ? total : logs.filter(l => l.category === c.key).length;
    return acc;
  }, {});

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to { transform: rotate(360deg); } }
        .au  { animation: fadeUp .4s ease both; }
        .au2 { animation: fadeUp .4s ease both; animation-delay:.06s; }
        .au3 { animation: fadeUp .4s ease both; animation-delay:.12s; }
        .au4 { animation: fadeUp .4s ease both; animation-delay:.18s; }
        .stat-card { transition: transform .2s ease, box-shadow .2s ease; }
        .stat-card:hover { transform: translateY(-3px); }
        .log-row { transition: background .15s ease; }
        .log-row:hover { background: #f8fafc !important; }
        .tab-btn { transition: all .18s ease; cursor: pointer; border: none; }
        .tab-btn:hover { opacity: .85; }
        .spinning { animation: spin 1s linear infinite; }
      `}</style>

      <div style={{ padding: '36px 40px', maxWidth: 1200, fontFamily: '"Inter", sans-serif' }}>

        {/* ── Header ── */}
        <div className="au" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <div style={{ width: 4, height: 28, borderRadius: 4, background: 'linear-gradient(180deg,#6366f1,#8b5cf6)' }} />
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}>
                Logs d&apos;Activité
              </h1>
            </div>
            <p style={{ margin: '0 0 0 16px', fontSize: 14, color: '#64748b' }}>
              Historique complet des activités système
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={handleRefresh}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '10px 18px', borderRadius: 10, cursor: 'pointer',
                fontSize: 13.5, fontWeight: 600, color: '#475569',
                background: '#fff', border: '1px solid #e2e8f0',
                transition: 'all .15s',
              }}
            >
              <RefreshCw size={15} className={refreshing ? 'spinning' : ''} />
              Actualiser
            </button>
            <button
              onClick={handleExport}
              disabled={exporting}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '10px 20px', borderRadius: 10, cursor: 'pointer',
                fontSize: 13.5, fontWeight: 600, color: '#fff',
                background: exporting ? '#a5b4fc' : 'linear-gradient(135deg,#6366f1,#4f46e5)',
                border: 'none',
                boxShadow: '0 4px 14px rgba(99,102,241,.35)',
                transition: 'all .15s',
              }}
            >
              <Download size={15} />
              {exporting ? 'Export...' : 'Exporter'}
            </button>
          </div>
        </div>

        {/* ── Stats cards ── */}
        <div className="au2" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 18, marginBottom: 28 }}>
          {[
            { label: "Événements aujourd'hui", value: stats.eventsToday, icon: Activity,  color: '#6366f1', bg: 'rgba(99,102,241,.1)' },
            { label: 'Connexions',             value: stats.logins,       icon: LogIn,     color: '#0ea5e9', bg: 'rgba(14,165,233,.1)' },
            { label: 'Réunions créées',        value: stats.meetingsCreated, icon: Video, color: '#10b981', bg: 'rgba(16,185,129,.1)' },
            { label: 'Alertes',                value: stats.alerts,       icon: AlertTriangle, color: '#ef4444', bg: 'rgba(239,68,68,.1)' },
          ].map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="stat-card" style={{
              background: '#fff', borderRadius: 16, padding: '22px 24px',
              boxShadow: '0 2px 16px rgba(0,0,0,.06)', border: '1px solid rgba(0,0,0,.05)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ width: 42, height: 42, borderRadius: 12, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={20} color={color} />
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 32, fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{statsError ? '-' : value.toLocaleString()}</p>
              <p style={{ margin: '6px 0 0', fontSize: 12.5, color: '#64748b', fontWeight: 500 }}>{label}</p>
            </div>
          ))}
        </div>

        {/* ── Search + Tabs + Table ── */}
        <div className="au3" style={{
          background: '#fff', borderRadius: 20,
          boxShadow: '0 2px 16px rgba(0,0,0,.06)', border: '1px solid rgba(0,0,0,.05)',
          overflow: 'hidden',
        }}>
          {/* Search bar */}
          <div style={{ padding: '20px 24px 0' }}>
            <div style={{ position: 'relative', marginBottom: 18 }}>
              <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher dans les logs..."
                style={{
                  width: '100%', padding: '11px 14px 11px 40px',
                  borderRadius: 10, border: '1px solid #e2e8f0',
                  fontSize: 13.5, color: '#0f172a', background: '#f8fafc',
                  outline: 'none', boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Category tabs */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingBottom: 0 }}>
              {CATEGORIES.map(({ key, label }) => {
                const count  = countMap[key] ?? 0;
                const active = category === key;
                return (
                  <button
                    key={key}
                    onClick={() => setCategory(key)}
                    className="tab-btn"
                    style={{
                      padding: '7px 14px', borderRadius: 8,
                      fontSize: 13, fontWeight: active ? 700 : 500,
                      color: active ? '#fff' : '#64748b',
                      background: active ? 'linear-gradient(135deg,#6366f1,#4f46e5)' : '#f1f5f9',
                      boxShadow: active ? '0 4px 12px rgba(99,102,241,.3)' : 'none',
                    }}
                  >
                    {label}{count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: '#f1f5f9', margin: '16px 0 0' }} />

          {/* Logs list */}
          <div style={{ padding: '8px 0 8px' }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8', fontSize: 14 }}>
                <RefreshCw size={22} style={{ marginBottom: 12, display: 'block', margin: '0 auto 12px' }} className="spinning" />
                Chargement des logs...
              </div>
            ) : logs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
                <Activity size={40} style={{ marginBottom: 12, opacity: 0.4, display: 'block', margin: '0 auto 12px' }} />
                <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>Aucun log trouvé</p>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>Les activités apparaîtront ici au fil des actions.</p>
              </div>
            ) : (
              logs.map((log, i) => {
                const Icon   = CATEGORY_ICON[log.category] ?? Activity;
                const color  = CATEGORY_COLOR[log.category] ?? '#6366f1';
                const st     = STATUS_CONFIG[log.status];
                const StIcon = st.icon;
                return (
                  <div key={log.id} className="log-row" style={{
                    display: 'flex', alignItems: 'flex-start', gap: 16,
                    padding: '16px 24px',
                    borderBottom: i < logs.length - 1 ? '1px solid #f1f5f9' : 'none',
                  }}>
                    {/* Icon */}
                    <div style={{
                      width: 40, height: 40, borderRadius: 12, flexShrink: 0,
                      background: `${color}15`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Icon size={18} color={color} />
                    </div>

                    {/* Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: '0 0 3px', fontSize: 14, fontWeight: 600, color: '#0f172a' }}>
                        {log.action}
                      </p>
                      {log.description && (
                        <p style={{ margin: '0 0 6px', fontSize: 13, color: '#475569' }}>
                          {log.description}
                        </p>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        {log.userName && (
                          <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>
                            {log.userName}
                          </span>
                        )}
                        {log.userEmail && (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>
                            {log.userEmail}
                          </span>
                        )}
                        {log.ipAddress && (
                          <span style={{ fontSize: 12, color: '#94a3b8', fontFamily: 'monospace' }}>
                            {log.ipAddress}
                          </span>
                        )}
                        <span style={{ fontSize: 12, color: '#94a3b8' }}>
                          {formatDate(log.createdAt)}
                        </span>
                      </div>
                    </div>

                    {/* Status badge */}
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      padding: '5px 12px', borderRadius: 20, flexShrink: 0,
                      background: st.bg, color: st.color,
                      fontSize: 12, fontWeight: 700,
                    }}>
                      <StIcon size={13} />
                      {st.label}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer count */}
          {!loading && logs.length > 0 && (
            <div style={{
              padding: '12px 24px', borderTop: '1px solid #f1f5f9',
              fontSize: 12.5, color: '#94a3b8', display: 'flex', justifyContent: 'space-between',
            }}>
              <span>{logs.length} log{logs.length > 1 ? 's' : ''} affiché{logs.length > 1 ? 's' : ''}</span>
              {total > logs.length && (
                <span style={{ color: '#6366f1', fontWeight: 600 }}>
                  {total - logs.length} de plus disponibles — affinez la recherche
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
