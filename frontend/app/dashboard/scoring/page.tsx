'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  Tooltip, CartesianGrid, BarChart, Bar, Cell,
} from 'recharts';
import {
  FlaskConical, TrendingUp, Mic, FileText, Bot, RefreshCw,
  Activity, CheckCircle, AlertTriangle, Clock, Users, Zap,
  Filter, Eye, Video, ChevronLeft, ChevronRight
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface DashboardData {
  totals: { transcriptions: number; summaries: number; ragChats: number };
  transcription: {
    avgTtr: number; avgOverallQuality: number; avgFluency: number;
    avgCompleteness: number; avgCoherence: number;
    avgSpeakersCount: number; avgGini: number;
  };
  summary: {
    avgRouge1: number; avgRouge2: number; avgRougeL: number;
    avgSemanticSimilarity: number; avgFaithfulness: number;
    avgCoherence: number; avgCoverage: number; avgKeyPointsRelevance: number;
    avgConciseness: number;
  };
  rag: {
    avgContextRelevance: number; avgAnswerFaithfulness: number;
    avgAnswerRelevance: number; avgHallucinationRisk: number; avgLatencyMs: number;
  };
  timeline: { date: string; type: string; overallQuality: number }[];
  recentScores: any[];
}

interface UserMeetingSummary {
  recordingId: string;
  meetingId: string | null;
  meetingTitle: string;
  meetingDate: string;
  platform: string | null;
  status: string;
  transcriptionQuality: number | null;
  transcriptionFluency: number | null;
  speakersCount: number | null;
  gini: number | null;
  ttr: number | null;
  rougeL: number | null;
  rouge1: number | null;
  semanticSimilarity: number | null;
  summaryFaithfulness: number | null;
  ragFaithfulness: number | null;
  ragRelevance: number | null;
  hallucinationRisk: number | null;
  ragLatencyMs: number | null;
  overallScore: number | null;
  badge: 'excellent' | 'bon' | 'moyen' | 'na';
  hasTranscriptionScore: boolean;
  hasSummaryScore: boolean;
  hasRagScore: boolean;
  scoredAt: string | null;
}

interface TeamFilter {
  id: string;
  name: string;
  meetingCount: number;
}

// ─── Utilitaires ──────────────────────────────────────────────────────────────
const pct = (v: number | null | undefined) =>
  v != null ? `${(v * 100).toFixed(1)}%` : '—';

const fmtDate = (d: string | null | undefined) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
};

const qualityColor = (v: number | null | undefined) => {
  if (v == null) return '#64748b';
  if (v >= 0.8) return '#10b981';
  if (v >= 0.6) return '#f59e0b';
  return '#ef4444';
};

const qualityLabel = (v: number | null | undefined) => {
  if (v == null) return '—';
  if (v >= 0.8) return 'Excellent';
  if (v >= 0.6) return 'Bon';
  return 'À améliorer';
};

const qualityIcon = (v: number | null | undefined) => {
  if (v == null) return <Activity size={14} />;
  if (v >= 0.8) return <CheckCircle size={14} />;
  return <AlertTriangle size={14} />;
};

// ─── Sous-composants UI ───────────────────────────────────────────────────────
function KpiCard({
  icon, label, value, sub, color = '#6366f1',
}: {
  icon: React.ReactNode; label: string; value: string;
  sub?: string; color?: string;
}) {
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-color)',
      borderLeft: `4px solid ${color}`,
      borderRadius: 16,
      padding: '20px 24px',
      display: 'flex', flexDirection: 'column', gap: 10,
      position: 'relative', overflow: 'hidden',
      transition: 'transform 0.2s, box-shadow 0.2s',
      boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
        (e.currentTarget as HTMLDivElement).style.boxShadow = `0 8px 24px ${color}25`;
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
        (e.currentTarget as HTMLDivElement).style.boxShadow = '0 2px 8px rgba(0,0,0,0.06)';
      }}
    >
      <div style={{
        position: 'absolute', top: 0, right: 0, width: 80, height: 80,
        background: `radial-gradient(circle, ${color}12 0%, transparent 70%)`,
        borderRadius: '0 16px 0 80px',
      }} />
      <div style={{
        width: 40, height: 40, borderRadius: 12,
        background: `${color}15`, display: 'flex',
        alignItems: 'center', justifyContent: 'center', color,
      }}>
        {icon}
      </div>
      <div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>{label}</p>
        <p style={{ margin: '4px 0 0', fontSize: 26, fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1 }}>
          {value}
        </p>
        {sub && <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{sub}</p>}
      </div>
    </div>
  );
}

function ScoreGauge({ value, label, color }: { value: number | null; label: string; color: string }) {
  const pctVal = value != null ? Math.round(value * 100) : 0;
  const r = 36;
  const circ = 2 * Math.PI * r;
  const strokeDash = value != null ? (value * circ) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <svg width={90} height={90} viewBox="0 0 90 90">
        <circle cx={45} cy={45} r={r} fill="none" stroke="var(--border-subtle)" strokeWidth={8} />
        <circle
          cx={45} cy={45} r={r} fill="none"
          stroke={color} strokeWidth={8}
          strokeDasharray={`${strokeDash} ${circ}`}
          strokeLinecap="round"
          transform="rotate(-90 45 45)"
          style={{ transition: 'stroke-dasharray 0.8s ease' }}
        />
        <text x={45} y={49} textAnchor="middle" fontSize={15} fontWeight={800} fill="var(--text-main)">
          {value != null ? `${pctVal}%` : '—'}
        </text>
      </svg>
      <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', maxWidth: 80 }}>{label}</p>
    </div>
  );
}

function SectionCard({ title, icon, children, color = '#6366f1' }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; color?: string;
}) {
  return (
    <div style={{
      background: 'var(--bg-card)', border: '1px solid var(--border-color)',
      borderRadius: 16, padding: 24,
      boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8,
          background: `${color}15`, display: 'flex',
          alignItems: 'center', justifyContent: 'center', color,
        }}>
          {icon}
        </div>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-main)' }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function ScoreRow({ label, value, tooltip }: { label: string; value: number | null; tooltip?: string }) {
  const c = qualityColor(value);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '8px 0', borderBottom: '1px solid var(--border-subtle)',
    }} title={tooltip}>
      <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 80, height: 6, background: 'var(--bg-card-deep)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${value != null ? value * 100 : 0}%`,
            background: `linear-gradient(90deg, ${c}80, ${c})`,
            borderRadius: 3, transition: 'width 0.8s ease',
          }} />
        </div>
        <span style={{ fontSize: 13, fontWeight: 700, color: c, minWidth: 42, textAlign: 'right' }}>
          {pct(value)}
        </span>
      </div>
    </div>
  );
}

// ─── Page principale ───────────────────────────────────────────────────────────
export default function ScoringPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [myMeetings, setMyMeetings] = useState<UserMeetingSummary[]>([]);
  const [teams, setTeams] = useState<TeamFilter[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [userRole, setUserRole] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'my_meetings' | 'transcription' | 'summary' | 'rag'>('overview');

  // Pagination pour "Mes Réunions"
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Charger profil utilisateur (rôle) et équipes si admin
  useEffect(() => {
    async function initUser() {
      try {
        const meRes = await api.get('/auth/me');
        setUserRole(meRes.data.role);
        if (meRes.data.role === 'admin') {
          const teamsRes = await api.get('/scoring/teams');
          setTeams(teamsRes.data);
        }
      } catch (err) {
        console.error('Error fetching user profile:', err);
      }
    }
    initUser();
  }, []);

  // Chargement du dashboard et des réunions de l'utilisateur
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const url = selectedTeamId ? `/scoring/dashboard?teamId=${selectedTeamId}` : '/scoring/dashboard';
      const [dashRes, myRes] = await Promise.all([
        api.get(url),
        api.get('/scoring/my-recordings'),
      ]);
      setData(dashRes.data);
      setMyMeetings(myRes.data);
    } catch (e) {
      console.error('Scoring load error:', e);
    } finally {
      setLoading(false);
    }
  }, [selectedTeamId]);

  useEffect(() => { load(); }, [load]);

  // Données Radar
  const radarData = data ? [
    { metric: 'Qualité\nTranscription', value: data.transcription.avgOverallQuality ?? 0 },
    { metric: 'Fidélité\nRésumé', value: data.summary.avgFaithfulness ?? 0 },
    { metric: 'ROUGE-L', value: data.summary.avgRougeL ?? 0 },
    { metric: 'RAG\nPertinence', value: data.rag.avgAnswerRelevance ?? 0 },
    { metric: 'RAG\nFidélité', value: data.rag.avgAnswerFaithfulness ?? 0 },
    { metric: 'Similarité\nSém.', value: data.summary.avgSemanticSimilarity ?? 0 },
  ] : [];

  // Timeline
  const timelineData = data?.timeline?.map(t => ({
    date: fmtDate(t.date),
    type: t.type,
    score: t.overallQuality != null ? parseFloat((t.overallQuality * 100).toFixed(1)) : null,
  })) ?? [];

  // Score global
  const globalScore = data ? (() => {
    const vals = [
      data.transcription.avgOverallQuality,
      data.summary.avgFaithfulness,
      data.rag.avgAnswerRelevance,
    ].filter(v => v != null) as number[];
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  })() : null;

  // Calcul pagination
  const totalPages = Math.ceil(myMeetings.length / pageSize) || 1;
  const paginatedMeetings = myMeetings.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const tabs = [
    { id: 'overview', label: 'Vue globale', icon: <Activity size={14} /> },
    { id: 'my_meetings', label: `Mes Réunions (${myMeetings.length})`, icon: <Video size={14} /> },
    { id: 'transcription', label: 'Transcription & Diarisation', icon: <Mic size={14} /> },
    { id: 'summary', label: 'Résumé & Points clés', icon: <FileText size={14} /> },
    { id: 'rag', label: 'RAG Assistant', icon: <Bot size={14} /> },
  ] as const;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-page)',
      padding: '32px',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
    }}>
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32, flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 14,
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 8px 24px #6366f130',
          }}>
            <FlaskConical size={24} color="white" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: 'var(--text-main)' }}>
              Évaluation & Scoring IA
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              KPIs scientifiques — Groq/LLaMA 3 (juge) · Mistral (embed) · ROUGE
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Filtre d'équipe pour l'Admin */}
          {userRole === 'admin' && teams.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-input)', border: '1px solid var(--border-color)', padding: '6px 12px', borderRadius: 10 }}>
              <Filter size={14} color="var(--text-muted)" />
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Équipe:</span>
              <select
                value={selectedTeamId}
                onChange={e => { setSelectedTeamId(e.target.value); setCurrentPage(1); }}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', fontSize: 13, fontWeight: 600, cursor: 'pointer', outline: 'none' }}
              >
                <option value="" style={{ background: 'var(--bg-card)' }}>Toutes les équipes</option>
                {teams.map(t => (
                  <option key={t.id} value={t.id} style={{ background: 'var(--bg-card)' }}>
                    {t.name} ({t.meetingCount} réunions)
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={load}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 18px', borderRadius: 10,
              background: loading ? '#334155' : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              border: 'none', color: 'white', fontSize: 13, fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'opacity 0.2s',
            }}
          >
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            {loading ? 'Chargement…' : 'Actualiser'}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {loading && !data ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
          <div style={{ textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={32} style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
            <p>Chargement des données de scoring…</p>
          </div>
        </div>
      ) : !data ? (
        <div style={{
          background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16,
          padding: 48, textAlign: 'center', color: '#64748b',
        }}>
          <FlaskConical size={48} style={{ marginBottom: 12, opacity: 0.4, color: '#94a3b8' }} />
          <p style={{ fontSize: 16, fontWeight: 600, color: '#475569' }}>Aucune donnée de scoring disponible</p>
          <p style={{ fontSize: 13, color: '#94a3b8' }}>Les scores seront générés automatiquement après traitement des réunions.</p>
        </div>
      ) : (
        <div style={{ animation: 'fadeIn 0.4s ease' }}>

          {/* ── KPI Cards globales ──────────────────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16, marginBottom: 28 }}>
            <KpiCard
              icon={<TrendingUp size={20} />}
              label="Score IA Moyenne"
              value={globalScore != null ? `${(globalScore * 100).toFixed(0)}%` : '—'}
              sub={qualityLabel(globalScore)}
              color={qualityColor(globalScore)}
            />
            <KpiCard
              icon={<Mic size={20} />}
              label="Transcriptions évaluées"
              value={String(data.totals.transcriptions)}
              sub="enregistrements"
              color="#6366f1"
            />
            <KpiCard
              icon={<FileText size={20} />}
              label="Résumés évalués"
              value={String(data.totals.summaries)}
              sub="réunions"
              color="#10b981"
            />
            <KpiCard
              icon={<Bot size={20} />}
              label="Chats RAG évalués"
              value={String(data.totals.ragChats)}
              sub="échanges"
              color="#f59e0b"
            />
            <KpiCard
              icon={<Zap size={20} />}
              label="Latence RAG moy."
              value={data.rag.avgLatencyMs != null ? `${Math.round(data.rag.avgLatencyMs)}ms` : '—'}
              sub="end-to-end"
              color="#8b5cf6"
            />
          </div>

          {/* ── Tabs Navigation ────────────────────────────────────────── */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: '#f1f5f9', padding: 4, borderRadius: 12, width: 'fit-content', flexWrap: 'wrap', border: '1px solid #e2e8f0' }}>
            {tabs.map(tab => (
              <button
                key={tab.id}
                id={`scoring-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 16px', borderRadius: 8, border: 'none',
                  background: activeTab === tab.id
                    ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                    : 'transparent',
                  color: activeTab === tab.id ? 'white' : '#64748b',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>

          {/* ══ TAB : Vue globale ════════════════════════════════════════ */}
          {activeTab === 'overview' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <SectionCard title="Radar multi-KPI" icon={<Activity size={16} />} color="#6366f1">
                {radarData.some(d => d.value > 0) ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="#334155" />
                      <PolarAngleAxis dataKey="metric" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <Radar
                        name="Score moyen"
                        dataKey="value"
                        stroke="#6366f1"
                        fill="#6366f1"
                        fillOpacity={0.3}
                        dot={{ fill: '#6366f1', r: 3 }}
                      />
                      <Tooltip
                        formatter={(v: any) => [`${(v * 100).toFixed(1)}%`, 'Score']}
                        contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }}
                        labelStyle={{ color: '#94a3b8' }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                ) : (
                  <p style={{ color: '#64748b', textAlign: 'center', padding: 40 }}>
                    Données insuffisantes pour le radar
                  </p>
                )}
              </SectionCard>

              <SectionCard title="Évolution des scores" icon={<TrendingUp size={16} />} color="#10b981">
                {timelineData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={timelineData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={v => `${v}%`} />
                      <Tooltip
                        contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }}
                        formatter={(v: any) => [`${(v * 100).toFixed(1)}%`, 'Score']}
                      />
                      <Line
                        type="monotone" dataKey="score"
                        stroke="#6366f1" strokeWidth={2}
                        dot={{ fill: '#6366f1', r: 3 }}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p style={{ color: '#64748b', textAlign: 'center', padding: 40 }}>
                    Aucune donnée temporelle
                  </p>
                )}
              </SectionCard>

              <SectionCard title="Résumé Transcription & Diarisation" icon={<Mic size={16} />} color="#6366f1">
                <div style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16 }}>
                  <ScoreGauge value={data.transcription.avgOverallQuality} label="Qualité globale" color="#6366f1" />
                  <ScoreGauge value={data.transcription.avgFluency} label="Fluidité" color="#8b5cf6" />
                  <ScoreGauge value={data.transcription.avgCompleteness} label="Complétude" color="#a78bfa" />
                </div>
              </SectionCard>

              <SectionCard title="Résumé RAG / Assistant" icon={<Bot size={16} />} color="#f59e0b">
                <div style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16 }}>
                  <ScoreGauge value={data.rag.avgAnswerFaithfulness} label="Fidélité sources" color="#f59e0b" />
                  <ScoreGauge value={data.rag.avgAnswerRelevance} label="Pertinence" color="#fb923c" />
                  <ScoreGauge value={data.rag.avgContextRelevance} label="Contexte récupéré" color="#fbbf24" />
                </div>
              </SectionCard>
            </div>
          )}

          {/* ══ TAB : Mes Réunions (avec Pagination) ═════════════════════ */}
          {activeTab === 'my_meetings' && (
            <SectionCard title="Mes Réunions — Résultats & Badges IA" icon={<Video size={16} />} color="#6366f1">
              {myMeetings.length === 0 ? (
                <p style={{ color: '#64748b', textAlign: 'center', padding: 30 }}>
                  Aucune réunion scorée pour votre compte / équipe.
                </p>
              ) : (
                <>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid #334155', color: '#64748b', textAlign: 'left' }}>
                          <th style={{ padding: '10px 14px' }}>Réunion</th>
                          <th style={{ padding: '10px 14px' }}>Date</th>
                          <th style={{ padding: '10px 14px' }}>Score Global</th>
                          <th style={{ padding: '10px 14px' }}>Transcription</th>
                          <th style={{ padding: '10px 14px' }}>Résumé (ROUGE-L / Fidélité)</th>
                          <th style={{ padding: '10px 14px' }}>RAG Fidélité</th>
                          <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedMeetings.map((item) => {
                          const badgeColor =
                            item.badge === 'excellent' ? '#10b981' :
                            item.badge === 'bon' ? '#f59e0b' :
                            item.badge === 'moyen' ? '#ef4444' : '#64748b';

                          const badgeLabel =
                            item.badge === 'excellent' ? '🟢 Excellent' :
                            item.badge === 'bon' ? '🟡 Bon' :
                            item.badge === 'moyen' ? '🔴 À améliorer' : '⚪ En attente';

                          return (
                            <tr key={item.recordingId} style={{ borderBottom: '1px solid #0f172a' }}>
                              <td style={{ padding: '12px 14px' }}>
                                <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-main)' }}>{item.meetingTitle}</p>
                                {item.platform && (
                                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.platform}</span>
                                )}
                              </td>
                              <td style={{ padding: '12px 14px', color: 'var(--text-muted)', fontSize: 12 }}>
                                {fmtDate(item.meetingDate)}
                              </td>
                              <td style={{ padding: '12px 14px' }}>
                                <span style={{
                                  padding: '4px 10px', borderRadius: 8, fontSize: 12, fontWeight: 700,
                                  background: `${badgeColor}20`, color: badgeColor, border: `1px solid ${badgeColor}40`,
                                }}>
                                  {badgeLabel} ({item.overallScore ? `${(item.overallScore * 100).toFixed(0)}%` : '—'})
                                </span>
                              </td>
                              <td style={{ padding: '12px 14px', color: '#94a3b8' }}>
                                {item.hasTranscriptionScore ? (
                                  <div>
                                    <span style={{ fontWeight: 700, color: qualityColor(item.transcriptionQuality) }}>
                                      {pct(item.transcriptionQuality)}
                                    </span>
                                    <div style={{ fontSize: 11, color: '#64748b' }}>TTR: {pct(item.ttr)}</div>
                                  </div>
                                ) : '—'}
                              </td>
                              <td style={{ padding: '12px 14px', color: '#94a3b8' }}>
                                {item.hasSummaryScore ? (
                                  <div>
                                    <span style={{ fontWeight: 700, color: '#10b981' }}>ROUGE-L: {pct(item.rougeL)}</span>
                                    <div style={{ fontSize: 11, color: '#64748b' }}>Fidélité: {pct(item.summaryFaithfulness)}</div>
                                  </div>
                                ) : '—'}
                              </td>
                              <td style={{ padding: '12px 14px', color: '#94a3b8' }}>
                                {item.hasRagScore ? (
                                  <span style={{ fontWeight: 700, color: '#f59e0b' }}>
                                    {pct(item.ragFaithfulness)}
                                  </span>
                                ) : '—'}
                              </td>
                              <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                                <Link
                                  href={`/dashboard/scoring/${item.recordingId}`}
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 6,
                                    padding: '6px 12px', borderRadius: 8, background: '#334155',
                                    border: 'none', color: '#f1f5f9', fontSize: 12, fontWeight: 600,
                                    textDecoration: 'none', transition: 'background 0.2s',
                                  }}
                                >
                                  <Eye size={14} /> Page KPIs
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Contrôles de Pagination (Best Practice) */}
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    marginTop: 20, paddingTop: 16, borderTop: '1px solid #334155', flexWrap: 'wrap', gap: 12,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: '#64748b', fontSize: 12 }}>
                      <span>Afficher</span>
                      <select
                        value={pageSize}
                        onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                        style={{
                          background: '#0f172a', border: '1px solid #334155', color: '#f1f5f9',
                          borderRadius: 6, padding: '4px 8px', fontSize: 12, cursor: 'pointer', outline: 'none',
                        }}
                      >
                        <option value={5}>5 réunions</option>
                        <option value={10}>10 réunions</option>
                        <option value={20}>20 réunions</option>
                      </select>
                      <span>
                        sur <strong>{myMeetings.length}</strong> réunion(s) au total
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                        disabled={currentPage === 1}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 4,
                          padding: '6px 12px', borderRadius: 8, background: '#0f172a',
                          border: '1px solid #334155', color: currentPage === 1 ? '#475569' : '#f1f5f9',
                          fontSize: 12, fontWeight: 600, cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <ChevronLeft size={14} /> Précédent
                      </button>

                      <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, padding: '0 8px' }}>
                        Page {currentPage} sur {totalPages}
                      </span>

                      <button
                        onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                        disabled={currentPage === totalPages}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 4,
                          padding: '6px 12px', borderRadius: 8, background: '#0f172a',
                          border: '1px solid #334155', color: currentPage === totalPages ? '#475569' : '#f1f5f9',
                          fontSize: 12, fontWeight: 600, cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Suivant <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </SectionCard>
          )}

          {/* ══ TAB : Transcription ══════════════════════════════════════ */}
          {activeTab === 'transcription' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <SectionCard title="Qualité ASR (LLM-as-Judge via Groq / LLaMA 3)" icon={<Mic size={16} />} color="#6366f1">
                <ScoreRow label="Fluidité de la transcription" value={data.transcription.avgFluency} />
                <ScoreRow label="Complétude" value={data.transcription.avgCompleteness} />
                <ScoreRow label="Cohérence" value={data.transcription.avgCoherence} />
                <ScoreRow label="Qualité globale" value={data.transcription.avgOverallQuality} />
              </SectionCard>

              <SectionCard title="Richesse Lexicale & Diarisation" icon={<Users size={16} />} color="#8b5cf6">
                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: 16 }}>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#8b5cf6' }}>{pct(data.transcription.avgTtr)}</p>
                    <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b' }}>TTR moyen</p>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#a78bfa' }}>{data.transcription.avgSpeakersCount?.toFixed(1) ?? '—'}</p>
                    <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b' }}>Speakers / réunion</p>
                  </div>
                </div>
              </SectionCard>
            </div>
          )}

          {/* ══ TAB : Résumé ═════════════════════════════════════════════ */}
          {activeTab === 'summary' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <SectionCard title="ROUGE Scores" icon={<FileText size={16} />} color="#10b981">
                <div style={{ marginBottom: 16 }}>
                  <ResponsiveContainer width="100%" height={160}>
                    <BarChart data={[
                      { name: 'ROUGE-1', value: data.summary.avgRouge1 != null ? parseFloat((data.summary.avgRouge1 * 100).toFixed(1)) : 0 },
                      { name: 'ROUGE-2', value: data.summary.avgRouge2 != null ? parseFloat((data.summary.avgRouge2 * 100).toFixed(1)) : 0 },
                      { name: 'ROUGE-L', value: data.summary.avgRougeL != null ? parseFloat((data.summary.avgRougeL * 100).toFixed(1)) : 0 },
                    ]}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#0f172a" />
                      <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={v => `${v}%`} />
                      <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {['#10b981', '#059669', '#047857'].map((c, i) => (
                          <Cell key={i} fill={c} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard title="Évaluation LLM-as-Judge (Groq LLaMA 3)" icon={<CheckCircle size={16} />} color="#10b981">
                <ScoreRow label="Fidélité aux sources" value={data.summary.avgFaithfulness} />
                <ScoreRow label="Cohérence narrative" value={data.summary.avgCoherence} />
                <ScoreRow label="Couverture des sujets" value={data.summary.avgCoverage} />
                <ScoreRow label="Similarité sémantique" value={data.summary.avgSemanticSimilarity} />
              </SectionCard>
            </div>
          )}

          {/* ══ TAB : RAG ════════════════════════════════════════════════ */}
          {activeTab === 'rag' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <SectionCard title="KPIs RAGAS-inspired" icon={<Bot size={16} />} color="#f59e0b">
                <ScoreRow label="Pertinence du contexte récupéré" value={data.rag.avgContextRelevance} />
                <ScoreRow label="Fidélité de la réponse" value={data.rag.avgAnswerFaithfulness} />
                <ScoreRow label="Pertinence de la réponse" value={data.rag.avgAnswerRelevance} />
              </SectionCard>

              <SectionCard title="Performance & Latence" icon={<Clock size={16} />} color="#8b5cf6">
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <p style={{ margin: 0, fontSize: 48, fontWeight: 800, color: '#8b5cf6' }}>
                    {data.rag.avgLatencyMs != null ? `${Math.round(data.rag.avgLatencyMs)}` : '—'}
                    <span style={{ fontSize: 18, fontWeight: 500, color: '#64748b' }}>ms</span>
                  </p>
                  <p style={{ margin: '8px 0 0', fontSize: 13, color: '#64748b' }}>
                    Latence moyenne end-to-end
                  </p>
                </div>
              </SectionCard>
            </div>
          )}

          {/* ── Scores récents ──────────────────────────────────────────── */}
          {data.recentScores?.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <SectionCard title="Dernières évaluations globales" icon={<Activity size={16} />} color="#6366f1">
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #334155' }}>
                        {['Type', 'ID Réunion', 'Qualité', 'Fidélité', 'Similitude', 'Date', 'Action'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentScores.slice(0, 8).map((s: any, i: number) => {
                        const quality = s.transcriptionOverallQuality ?? s.summaryFaithfulness ?? s.ragAnswerFaithfulness;
                        const c = qualityColor(quality);
                        const recId = s.recordingId;
                        return (
                          <tr key={i} style={{ borderBottom: '1px solid #0f172a' }}>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{
                                background: s.type === 'transcription' ? '#6366f120' : s.type === 'summary' ? '#10b98120' : '#f59e0b20',
                                color: s.type === 'transcription' ? '#6366f1' : s.type === 'summary' ? '#10b981' : '#f59e0b',
                                padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                              }}>
                                {s.type}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', color: '#94a3b8', fontFamily: 'monospace', fontSize: 11 }}>
                              {recId?.slice(0, 8) ?? s.chatId?.slice(0, 8) ?? '—'}…
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: c }}>
                                {qualityIcon(quality)}
                                <span style={{ fontWeight: 700 }}>{pct(quality)}</span>
                              </div>
                            </td>
                            <td style={{ padding: '10px 12px', color: '#94a3b8' }}>
                              {pct(s.summaryFaithfulness ?? s.ragAnswerFaithfulness)}
                            </td>
                            <td style={{ padding: '10px 12px', color: '#94a3b8' }}>
                              {pct(s.semanticSimilarity ?? s.ragContextRelevance)}
                            </td>
                            <td style={{ padding: '10px 12px', color: '#64748b' }}>
                              {fmtDate(s.createdAt)}
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              {recId && (
                                <Link
                                  href={`/dashboard/scoring/${recId}`}
                                  style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', padding: 0 }}
                                  title="Consulter les détails du scoring de la réunion"
                                >
                                  <Eye size={14} />
                                </Link>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
