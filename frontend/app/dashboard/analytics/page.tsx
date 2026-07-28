'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Calendar, Clock, TrendingUp, Mic, Users, Video, RefreshCw, BarChart3 } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface UserAnalytics {
  kpi: {
    totalMeetings: number;
    organised: number;
    participated: number;
    analysed: number;
    totalDuration: string;
  };
  meetingsByMonth: { month: string; count: number }[];
  meetingsByPlatform: { platform: string; count: number }[];
  topCollaborators: { name: string; count: number }[];
  recentMeetings: {
    id: string; title: string; platform: string; status: string;
    createdAt: string; startTime: string;
  }[];
}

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
  scheduled: 'Planifiée', in_progress: 'En cours',
  processed: 'Traitée', cancelled: 'Annulée',
};
const MONTH_LABELS = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
const fmt = (d: string) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ─── SVG Bar Chart (fixed: label always visible with top padding) ─────────────
function BarChart({ data, color = '#6366f1', height = 140 }: {
  data: { label: string; value: number }[];
  color?: string; height?: number;
}) {
  const max = Math.max(...data.map(d => d.value), 1);
  const PAD_TOP = 26; // space above bars for labels
  const totalH = height + PAD_TOP;
  return (
    <svg viewBox={`0 0 ${Math.max(data.length * 42, 400)} ${totalH + 30}`} style={{ width: '100%', display: 'block' }}>
      {data.map((d, i) => {
        const barH = Math.max((d.value / max) * height, d.value > 0 ? 4 : 0);
        const x = i * 42 + 5;
        const barTop = PAD_TOP + (height - barH);
        const labelInside = barH > 28;
        return (
          <g key={i}>
            <rect x={x} y={PAD_TOP + height} width={32} height={0} fill={color} rx={5} opacity={0}>
              <animate attributeName="height" from="0" to={String(barH)} dur="0.5s" begin={`${i * 0.04}s`} fill="freeze" />
              <animate attributeName="y" from={String(PAD_TOP + height)} to={String(barTop)} dur="0.5s" begin={`${i * 0.04}s`} fill="freeze" />
              <animate attributeName="opacity" from="0" to="0.9" dur="0.3s" begin={`${i * 0.04}s`} fill="freeze" />
            </rect>
            {d.value > 0 && (
              <text
                x={x + 16}
                y={labelInside ? barTop + 14 : barTop - 6}
                textAnchor="middle" fontSize={9} fontWeight={600}
                fill={labelInside ? '#fff' : '#475569'}
              >{d.value}</text>
            )}
            <text x={x + 16} y={totalH + 16} textAnchor="middle" fontSize={8} fill="#94a3b8">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Donut Chart (interactive: click segment to filter) ───────────────────────
function DonutChart({ data, selectedKey, onSelect }: {
  data: { label: string; value: number; color: string; key?: string }[];
  selectedKey?: string;
  onSelect?: (key: string | null) => void;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <p style={{ color: '#94a3b8', textAlign: 'center', padding: '24px 0', fontSize: 13 }}>Aucune donnée</p>;
  const R = 65, cx = 90, cy = 90, sw = 28;
  const circ = 2 * Math.PI * R;
  let off = 0;
  const segs = data.map(d => {
    const pct = d.value / total;
    const s = { ...d, pct, dash: pct * circ, offset: off };
    off += pct * circ;
    return s;
  });
  const hasSelection = !!selectedKey;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg viewBox="0 0 180 180" style={{ width: 140, height: 140, flexShrink: 0 }}>
        {segs.map((s, i) => {
          const isSel = selectedKey === (s.key ?? s.label);
          const dim = hasSelection && !isSel;
          return (
            <circle key={i}
              cx={cx} cy={cy}
              r={isSel ? R + 4 : R}
              fill="none" stroke={s.color}
              strokeWidth={isSel ? sw + 4 : sw}
              strokeDasharray={`${s.dash} ${circ}`}
              strokeDashoffset={-s.offset + circ / 4}
              opacity={dim ? 0.22 : 1}
              style={{ cursor: onSelect ? 'pointer' : 'default', transition: 'opacity 0.25s, r 0.2s, stroke-width 0.2s' }}
              onClick={() => onSelect?.(isSel ? null : (s.key ?? s.label))}
            />
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" fontSize={20} fontWeight={800} fill="#0f172a">
          {hasSelection ? segs.find(s => (s.key ?? s.label) === selectedKey)?.value ?? total : total}
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize={8} fill="#94a3b8">
          {hasSelection ? selectedKey : 'réunions'}
        </text>
      </svg>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7 }}>
        {segs.map((s, i) => {
          const isSel = selectedKey === (s.key ?? s.label);
          const dim = hasSelection && !isSel;
          return (
            <div key={i}
              onClick={() => onSelect?.(isSel ? null : (s.key ?? s.label))}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5,
                opacity: dim ? 0.3 : 1, transition: 'opacity 0.2s',
                cursor: onSelect ? 'pointer' : 'default',
                padding: '4px 8px', borderRadius: 8,
                background: isSel ? `${s.color}15` : 'transparent',
                border: isSel ? `1.5px solid ${s.color}40` : '1.5px solid transparent',
              }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 3, background: s.color, flexShrink: 0 }} />
              <span style={{ color: '#94a3b8', flex: 1, fontWeight: isSel ? 700 : 400 }}>{s.label}</span>
              <span style={{ fontWeight: 700, color: isSel ? s.color : '#f1f5f9' }}>{s.value}</span>
              <span style={{ color: '#64748b', fontSize: 11 }}>({Math.round(s.pct * 100)}%)</span>
              {isSel && <span style={{ color: s.color, fontSize: 10, fontWeight: 700 }}>✕</span>}
            </div>
          );
        })}
        {hasSelection && (
          <button onClick={() => onSelect?.(null)} style={{
            marginTop: 4, padding: '4px 10px', borderRadius: 8,
            border: '1px solid #1e3a5f', background: '#0f172a',
            fontSize: 11, color: '#94a3b8', cursor: 'pointer', fontWeight: 600,
          }}>Tout afficher</button>
        )}
      </div>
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
      background: 'var(--bg-card)', borderRadius: 18, padding: '22px 24px',
      boxShadow: `0 4px 24px ${shadow}`, border: '1px solid var(--border-color)',
      transition: 'transform 0.2s, box-shadow 0.2s',
    }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-3px)'; (e.currentTarget as HTMLElement).style.boxShadow = `0 8px 32px ${shadow}`; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLElement).style.boxShadow = `0 4px 24px ${shadow}`; }}
    >
      <div style={{ width: 46, height: 46, borderRadius: 14, background: gradient, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 6px 16px ${shadow}`, marginBottom: 16 }}>
        <Icon size={22} color="#fff" />
      </div>
      <p style={{ margin: 0, fontSize: 34, fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>{value}</p>
      <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>{label}</p>
      {sub && <p style={{ margin: '4px 0 0', fontSize: 11.5, color: 'var(--text-sub)' }}>{sub}</p>}
    </div>
  );
}

function Card({ title, children, style }: { title: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: 'var(--bg-card)', borderRadius: 20, padding: '24px 28px', boxShadow: '0 2px 16px rgba(0,0,0,0.08)', border: '1px solid var(--border-color)', ...style }}>
      <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700, color: 'var(--text-main)' }}>{title}</h3>
      {children}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function UserAnalyticsPage() {
  const [data, setData] = useState<UserAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const r = await api.get('/meetings/analytics/me');
      setData(r.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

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

  // Filter recent meetings by selected platform (client-side)
  const filteredRecentMeetings = (data?.recentMeetings || []).filter(m =>
    !selectedPlatform || m.platform === selectedPlatform
  );

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to { transform: rotate(360deg); } }
        .au { animation: fadeUp 0.4s ease both; }
      `}</style>

      <div style={{ padding: '36px 40px', maxWidth: 1300, background: 'var(--bg-page)', minHeight: '100vh' }}>

        {/* Header */}
        <div className="au" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <div style={{ width: 48, height: 48, borderRadius: 16, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(99,102,241,0.3)' }}>
                <BarChart3 size={24} color="#fff" />
              </div>
              <div>
                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.5px' }}>Mes Analytics</h1>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>Votre activité sur les 12 derniers mois</p>
              </div>
            </div>
          </div>
          <button onClick={fetchData} disabled={loading} style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px',
            borderRadius: 12, border: '1.5px solid var(--border-color)', background: 'var(--bg-card)',
            fontSize: 13, fontWeight: 600, color: 'var(--text-main)', cursor: 'pointer', transition: 'all 0.15s',
          }}>
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            Actualiser
          </button>
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: '100px 0', color: '#94a3b8' }}>
            <RefreshCw size={36} style={{ animation: 'spin 1s linear infinite', marginBottom: 16, opacity: 0.4 }} />
            <p style={{ margin: 0, fontSize: 14 }}>Calcul de vos analytics...</p>
          </div>
        )}

        {!loading && data && (
          <>
            {/* KPIs */}
            <div className="au" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 18, marginBottom: 28, animationDelay: '0.08s' }}>
              <KpiCard label="Réunions totales" value={data.kpi.totalMeetings} icon={Calendar}
                gradient="linear-gradient(135deg,#6366f1,#4f46e5)" shadow="rgba(99,102,241,0.2)" />
              <KpiCard label="Organisées" value={data.kpi.organised} icon={Mic}
                gradient="linear-gradient(135deg,#10b981,#059669)" shadow="rgba(16,185,129,0.2)"
                sub={data.kpi.totalMeetings > 0 ? `${Math.round((data.kpi.organised / data.kpi.totalMeetings) * 100)}% de vos réunions` : undefined} />
              <KpiCard label="En tant que participant" value={data.kpi.participated} icon={Video}
                gradient="linear-gradient(135deg,#0ea5e9,#0284c7)" shadow="rgba(14,165,233,0.2)" />
              <KpiCard label="Analysées par IA" value={data.kpi.analysed} icon={TrendingUp}
                gradient="linear-gradient(135deg,#8b5cf6,#7c3aed)" shadow="rgba(139,92,246,0.2)"
                sub={data.kpi.totalMeetings > 0 ? `${Math.round((data.kpi.analysed / data.kpi.totalMeetings) * 100)}% taux d'analyse` : undefined} />
              <KpiCard label="Temps total enregistrements" value={data.kpi.totalDuration} icon={Clock}
                gradient="linear-gradient(135deg,#f59e0b,#d97706)" shadow="rgba(245,158,11,0.2)" />
              <KpiCard label="Collaborateurs uniques" value={data.topCollaborators.length} icon={Users}
                gradient="linear-gradient(135deg,#ef4444,#dc2626)" shadow="rgba(239,68,68,0.2)" />
            </div>

            {/* Évolution mensuelle + Plateformes */}
            <div className="au" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 20, animationDelay: '0.14s' }}>
              <Card title="📈 Mon activité mensuelle">
                <BarChart data={monthBarData} color="#6366f1" height={140} />
              </Card>
              <Card title={`🌐 Mes plateformes${selectedPlatform ? ` — ${PLATFORM_LABELS[selectedPlatform]}` : ''}`}>
                <DonutChart
                  data={platDonut}
                  selectedKey={selectedPlatform ?? undefined}
                  onSelect={setSelectedPlatform}
                />
                {selectedPlatform && (
                  <p style={{ margin: '8px 0 0', fontSize: 11, color: '#6366f1', fontWeight: 600 }}>
                    🔍 Tableau filtré sur <strong>{PLATFORM_LABELS[selectedPlatform]}</strong>
                  </p>
                )}
              </Card>
            </div>

            {/* Collaborateurs + Dernières réunions */}
            <div className="au" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20, animationDelay: '0.2s' }}>
              <Card title="🤝 Mes collaborateurs fréquents">
                {data.topCollaborators.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {data.topCollaborators.map((c, i) => {
                      const max = Math.max(...data.topCollaborators.map(x => x.count), 1);
                      return (
                        <div key={i}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                            <div style={{
                              width: 34, height: 34, borderRadius: '50%',
                              background: `hsl(${(i * 73) % 360}, 55%, 55%)`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: '#fff', fontSize: 12, fontWeight: 700, flexShrink: 0,
                            }}>
                              {c.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || '?'}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</p>
                              <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>{c.count} réunion{c.count > 1 ? 's' : ''} en commun</p>
                            </div>
                            <span style={{ fontSize: 14, fontWeight: 800, color: '#6366f1' }}>{c.count}</span>
                          </div>
                          <div style={{ height: 5, background: 'var(--border-color)', borderRadius: 3, overflow: 'hidden' }}>
                            <div style={{ height: '100%', background: 'linear-gradient(90deg,#6366f1,#8b5cf6)', borderRadius: 3, width: `${(c.count / max) * 100}%`, transition: 'width 0.5s ease' }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p style={{ color: '#94a3b8', textAlign: 'center', padding: '24px 0', fontSize: 13 }}>Aucun collaborateur enregistré</p>
                )}
              </Card>

              <Card title={`🕒 Mes dernières réunions${selectedPlatform ? ` — ${PLATFORM_LABELS[selectedPlatform]}` : ''}`}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: '#0f172a' }}>
                        {['Titre', 'Plateforme', 'Statut', 'Date'].map(h => (
                          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', color: '#94a3b8', fontWeight: 600, borderBottom: '1px solid #1e3a5f', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecentMeetings.map(m => (
                        <tr key={m.id} style={{ borderBottom: '1px solid rgba(30,58,95,0.5)', transition: 'background 0.15s', cursor: 'pointer' }}
                          onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(30,58,95,0.3)'}
                          onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = ''}
                          onClick={() => window.location.href = `/meeting/${m.id}`}
                        >
                          <td style={{ padding: '12px 14px', fontWeight: 500, color: 'var(--text-primary)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ padding: '3px 10px', borderRadius: 20, background: `${PLATFORM_COLORS[m.platform] || '#94a3b8'}20`, color: PLATFORM_COLORS[m.platform] || '#64748b', fontWeight: 600, fontSize: 11.5 }}>
                              {PLATFORM_LABELS[m.platform] || m.platform}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ padding: '3px 10px', borderRadius: 20, background: `${STATUS_COLORS[m.status] || '#94a3b8'}20`, color: STATUS_COLORS[m.status] || '#64748b', fontWeight: 600, fontSize: 11.5 }}>
                              {STATUS_LABELS[m.status] || m.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: '#64748b', whiteSpace: 'nowrap' }}>{fmt(m.createdAt)}</td>
                        </tr>
                      ))}
                      {filteredRecentMeetings.length === 0 && (
                        <tr><td colSpan={4} style={{ padding: '28px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                          {selectedPlatform ? `Aucune réunion sur ${PLATFORM_LABELS[selectedPlatform]}` : 'Aucune réunion récente'}
                        </td></tr>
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
