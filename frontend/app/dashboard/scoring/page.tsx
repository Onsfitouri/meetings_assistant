'use client';

import { useEffect, useState, useCallback } from 'react';
import api from '@/lib/api';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  Tooltip, CartesianGrid, Legend, BarChart, Bar, Cell,
} from 'recharts';
import {
  FlaskConical, TrendingUp, Mic, FileText, Bot, RefreshCw,
  Activity, CheckCircle, AlertTriangle, Clock, Users, Zap,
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

// ─── Utilitaires ──────────────────────────────────────────────────────────────
const pct = (v: number | null | undefined) =>
  v != null ? `${(v * 100).toFixed(1)}%` : '—';

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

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
  if (v >= 0.6) return <AlertTriangle size={14} />;
  return <AlertTriangle size={14} />;
};

// ─── Sous-composants ──────────────────────────────────────────────────────────

function KpiCard({
  icon, label, value, sub, color = '#6366f1', trend,
}: {
  icon: React.ReactNode; label: string; value: string;
  sub?: string; color?: string; trend?: 'up' | 'down' | 'neutral';
}) {
  return (
    <div style={{
      background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
      border: '1px solid #334155',
      borderRadius: 16,
      padding: '20px 24px',
      display: 'flex', flexDirection: 'column', gap: 10,
      position: 'relative', overflow: 'hidden',
      transition: 'transform 0.2s, box-shadow 0.2s',
    }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
        (e.currentTarget as HTMLDivElement).style.boxShadow = `0 8px 32px ${color}30`;
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
        (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
      }}
    >
      {/* Glow accent */}
      <div style={{
        position: 'absolute', top: 0, right: 0, width: 80, height: 80,
        background: `radial-gradient(circle, ${color}20 0%, transparent 70%)`,
        borderRadius: '0 16px 0 80px',
      }} />
      <div style={{
        width: 40, height: 40, borderRadius: 12,
        background: `${color}20`, display: 'flex',
        alignItems: 'center', justifyContent: 'center', color,
      }}>
        {icon}
      </div>
      <div>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', fontWeight: 500 }}>{label}</p>
        <p style={{ margin: '4px 0 0', fontSize: 26, fontWeight: 800, color: '#f1f5f9', lineHeight: 1.1 }}>
          {value}
        </p>
        {sub && <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748b' }}>{sub}</p>}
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
        <circle cx={45} cy={45} r={r} fill="none" stroke="#1e293b" strokeWidth={8} />
        <circle
          cx={45} cy={45} r={r} fill="none"
          stroke={color} strokeWidth={8}
          strokeDasharray={`${strokeDash} ${circ}`}
          strokeLinecap="round"
          transform="rotate(-90 45 45)"
          style={{ transition: 'stroke-dasharray 0.8s ease' }}
        />
        <text x={45} y={49} textAnchor="middle" fontSize={15} fontWeight={800} fill="#f1f5f9">
          {value != null ? `${pctVal}%` : '—'}
        </text>
      </svg>
      <p style={{ margin: 0, fontSize: 11, color: '#94a3b8', textAlign: 'center', maxWidth: 80 }}>{label}</p>
    </div>
  );
}

function SectionCard({ title, icon, children, color = '#6366f1' }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; color?: string;
}) {
  return (
    <div style={{
      background: '#1e293b', border: '1px solid #334155',
      borderRadius: 16, padding: 24,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8,
          background: `${color}20`, display: 'flex',
          alignItems: 'center', justifyContent: 'center', color,
        }}>
          {icon}
        </div>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#f1f5f9' }}>{title}</h3>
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
      padding: '8px 0', borderBottom: '1px solid #0f172a',
    }} title={tooltip}>
      <span style={{ fontSize: 13, color: '#94a3b8' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {/* Mini progress bar */}
        <div style={{ width: 80, height: 6, background: '#0f172a', borderRadius: 3, overflow: 'hidden' }}>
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

const RADAR_COLORS = ['#6366f1', '#10b981', '#f59e0b'];

// ─── Page principale ───────────────────────────────────────────────────────────
export default function ScoringPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'transcription' | 'summary' | 'rag'>('overview');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/scoring/dashboard');
      setData(res.data);
    } catch (e) {
      console.error('Scoring dashboard error:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── Données pour le radar chart global ──────────────────────────────────
  const radarData = data ? [
    { metric: 'Qualité\nTranscription', value: data.transcription.avgOverallQuality ?? 0 },
    { metric: 'Fidélité\nRésumé', value: data.summary.avgFaithfulness ?? 0 },
    { metric: 'ROUGE-L', value: data.summary.avgRougeL ?? 0 },
    { metric: 'RAG\nPertinence', value: data.rag.avgAnswerRelevance ?? 0 },
    { metric: 'RAG\nFidélité', value: data.rag.avgAnswerFaithfulness ?? 0 },
    { metric: 'Similarité\nSém.', value: data.summary.avgSemanticSimilarity ?? 0 },
  ] : [];

  // ── Timeline reformatée ──────────────────────────────────────────────────
  const timelineData = data?.timeline?.map(t => ({
    date: fmtDate(t.date),
    type: t.type,
    score: t.overallQuality != null ? parseFloat((t.overallQuality * 100).toFixed(1)) : null,
  })) ?? [];

  // ── Score global moyen ──────────────────────────────────────────────────
  const globalScore = data ? (() => {
    const vals = [
      data.transcription.avgOverallQuality,
      data.summary.avgFaithfulness,
      data.rag.avgAnswerRelevance,
    ].filter(v => v != null) as number[];
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  })() : null;

  const tabs = [
    { id: 'overview', label: 'Vue globale', icon: <Activity size={14} /> },
    { id: 'transcription', label: 'Transcription & Diarisation', icon: <Mic size={14} /> },
    { id: 'summary', label: 'Résumé & Points clés', icon: <FileText size={14} /> },
    { id: 'rag', label: 'RAG Assistant', icon: <Bot size={14} /> },
  ] as const;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #0c1a2e 100%)',
      padding: '32px',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
    }}>
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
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
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#f1f5f9' }}>
              Évaluation IA
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>
              KPIs scientifiques — Transcription · Résumé · RAG
            </p>
          </div>
        </div>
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
          background: '#1e293b', border: '1px solid #334155', borderRadius: 16,
          padding: 48, textAlign: 'center', color: '#64748b',
        }}>
          <FlaskConical size={48} style={{ marginBottom: 12, opacity: 0.5 }} />
          <p style={{ fontSize: 16, fontWeight: 600, color: '#94a3b8' }}>Aucune donnée de scoring disponible</p>
          <p style={{ fontSize: 13 }}>Les scores seront générés automatiquement après traitement des réunions.</p>
        </div>
      ) : (
        <div style={{ animation: 'fadeIn 0.4s ease' }}>

          {/* ── KPI Cards globales ──────────────────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16, marginBottom: 28 }}>
            <KpiCard
              icon={<TrendingUp size={20} />}
              label="Score IA Global"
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

          {/* ── Tabs ────────────────────────────────────────────────────── */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: '#1e293b', padding: 4, borderRadius: 12, width: 'fit-content' }}>
            {tabs.map(tab => (
              <button
                key={tab.id}
                id={`scoring-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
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

              {/* Radar chart multi-KPI */}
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

              {/* Timeline des scores */}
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

              {/* Synthèse Transcription */}
              <SectionCard title="Résumé Transcription & Diarisation" icon={<Mic size={16} />} color="#6366f1">
                <div style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16 }}>
                  <ScoreGauge value={data.transcription.avgOverallQuality} label="Qualité globale" color="#6366f1" />
                  <ScoreGauge value={data.transcription.avgFluency} label="Fluidité" color="#8b5cf6" />
                  <ScoreGauge value={data.transcription.avgCompleteness} label="Complétude" color="#a78bfa" />
                </div>
                <div style={{ marginTop: 16, padding: '10px 14px', background: '#0f172a', borderRadius: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 12, color: '#64748b' }}>TTR moyen (richesse lexicale)</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>{pct(data.transcription.avgTtr)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <span style={{ fontSize: 12, color: '#64748b' }}>Gini speakers (0=équitable)</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>{data.transcription.avgGini?.toFixed(3) ?? '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <span style={{ fontSize: 12, color: '#64748b' }}>Speakers moy. / réunion</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>{data.transcription.avgSpeakersCount?.toFixed(1) ?? '—'}</span>
                  </div>
                </div>
              </SectionCard>

              {/* Synthèse RAG */}
              <SectionCard title="Résumé RAG / Assistant" icon={<Bot size={16} />} color="#f59e0b">
                <div style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16 }}>
                  <ScoreGauge value={data.rag.avgAnswerFaithfulness} label="Fidélité sources" color="#f59e0b" />
                  <ScoreGauge value={data.rag.avgAnswerRelevance} label="Pertinence" color="#fb923c" />
                  <ScoreGauge value={data.rag.avgContextRelevance} label="Contexte récupéré" color="#fbbf24" />
                </div>
                <div style={{ marginTop: 16, padding: '10px 14px', background: '#0f172a', borderRadius: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 12, color: '#64748b' }}>Risque hallucination</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: qualityColor(data.rag.avgHallucinationRisk ? 1 - data.rag.avgHallucinationRisk : null) }}>
                      {pct(data.rag.avgHallucinationRisk)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <span style={{ fontSize: 12, color: '#64748b' }}>Latence moyenne</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>
                      {data.rag.avgLatencyMs != null ? `${Math.round(data.rag.avgLatencyMs)} ms` : '—'}
                    </span>
                  </div>
                </div>
              </SectionCard>
            </div>
          )}

          {/* ══ TAB : Transcription ══════════════════════════════════════ */}
          {activeTab === 'transcription' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <SectionCard title="Qualité ASR (LLM-as-Judge)" icon={<Mic size={16} />} color="#6366f1">
                <ScoreRow label="Fluidité de la transcription" value={data.transcription.avgFluency} tooltip="Naturalité et continuité du texte transcrit" />
                <ScoreRow label="Complétude" value={data.transcription.avgCompleteness} tooltip="Proportion des paroles capturées" />
                <ScoreRow label="Cohérence" value={data.transcription.avgCoherence} tooltip="Logique du discours transcrit" />
                <ScoreRow label="Qualité globale" value={data.transcription.avgOverallQuality} tooltip="Score synthétique du juge LLM" />
                <div style={{ marginTop: 12, padding: '8px 12px', background: '#0f172a', borderRadius: 8 }}>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    <strong style={{ color: '#94a3b8' }}>Méthode :</strong> LLM-as-Judge via Mistral Large (0→1), sans transcription de référence humaine.
                  </p>
                </div>
              </SectionCard>

              <SectionCard title="Richesse Lexicale & Diarisation" icon={<Users size={16} />} color="#8b5cf6">
                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: 16 }}>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#8b5cf6' }}>
                      {pct(data.transcription.avgTtr)}
                    </p>
                    <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b' }}>TTR moyen</p>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#a78bfa' }}>
                      {data.transcription.avgSpeakersCount?.toFixed(1) ?? '—'}
                    </p>
                    <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b' }}>Speakers / réunion</p>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#c4b5fd' }}>
                      {data.transcription.avgGini?.toFixed(3) ?? '—'}
                    </p>
                    <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b' }}>Gini (équilibre)</p>
                  </div>
                </div>
                <div style={{ padding: '10px 14px', background: '#0f172a', borderRadius: 8 }}>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    <strong style={{ color: '#94a3b8' }}>TTR</strong> (Type-Token Ratio) : 1.0 = vocabulaire entièrement unique, 0 = répétitions totales.<br />
                    <strong style={{ color: '#94a3b8' }}>Gini</strong> : 0 = tous parlent également, 1 = un seul locuteur domine.
                  </p>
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
                      <Tooltip
                        contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }}
                        formatter={(v: any) => [`${v}%`]}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {['#10b981', '#059669', '#047857'].map((c, i) => (
                          <Cell key={i} fill={c} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ padding: '10px 14px', background: '#0f172a', borderRadius: 8 }}>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    <strong style={{ color: '#94a3b8' }}>ROUGE</strong> (Lin, 2004) mesure le chevauchement n-gram entre le résumé généré et la transcription source. ROUGE-L capture la plus longue sous-séquence commune.
                  </p>
                </div>
              </SectionCard>

              <SectionCard title="Évaluation LLM-as-Judge" icon={<CheckCircle size={16} />} color="#10b981">
                <ScoreRow label="Fidélité aux sources" value={data.summary.avgFaithfulness} tooltip="Le résumé reflète-t-il fidèlement la transcription ?" />
                <ScoreRow label="Cohérence narrative" value={data.summary.avgCoherence} tooltip="Le résumé est-il logiquement structuré ?" />
                <ScoreRow label="Couverture des sujets" value={data.summary.avgCoverage} tooltip="Les sujets principaux sont-ils tous couverts ?" />
                <ScoreRow label="Concision" value={data.summary.avgConciseness} tooltip="Le résumé est-il suffisamment condensé ?" />
                <ScoreRow label="Pertinence points clés" value={data.summary.avgKeyPointsRelevance} tooltip="Les key_points correspondent-ils aux sujets discutés ?" />
                <ScoreRow label="Similarité sémantique" value={data.summary.avgSemanticSimilarity} tooltip="Cosine similarity via Mistral Embeddings (remplace BERTScore)" />
              </SectionCard>
            </div>
          )}

          {/* ══ TAB : RAG ════════════════════════════════════════════════ */}
          {activeTab === 'rag' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <SectionCard title="KPIs RAGAS-inspired" icon={<Bot size={16} />} color="#f59e0b">
                <ScoreRow label="Pertinence du contexte récupéré" value={data.rag.avgContextRelevance} tooltip="Cosine similarity question↔chunks ChromaDB" />
                <ScoreRow label="Fidélité de la réponse" value={data.rag.avgAnswerFaithfulness} tooltip="La réponse se base-t-elle sur les sources ?" />
                <ScoreRow label="Pertinence de la réponse" value={data.rag.avgAnswerRelevance} tooltip="La réponse répond-elle bien à la question ?" />
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '8px 0', borderBottom: '1px solid #0f172a',
                }}>
                  <span style={{ fontSize: 13, color: '#94a3b8' }}>Risque hallucination</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 80, height: 6, background: '#0f172a', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: `${(data.rag.avgHallucinationRisk ?? 0) * 100}%`,
                        background: 'linear-gradient(90deg, #ef444480, #ef4444)',
                        borderRadius: 3, transition: 'width 0.8s ease',
                      }} />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#ef4444', minWidth: 42, textAlign: 'right' }}>
                      {pct(data.rag.avgHallucinationRisk)}
                    </span>
                  </div>
                </div>
                <div style={{ padding: '10px 14px', background: '#0f172a', borderRadius: 8, marginTop: 12 }}>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    <strong style={{ color: '#94a3b8' }}>Framework :</strong> Inspiré de RAGAS (Es et al., 2023). Risque hallucination bas = bonne ancrage aux sources.
                  </p>
                </div>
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
                  <div style={{ marginTop: 24, display: 'flex', justifyContent: 'center', gap: 24 }}>
                    <div style={{ textAlign: 'center' }}>
                      <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#94a3b8' }}>
                        {data.totals.ragChats}
                      </p>
                      <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b' }}>Échanges évalués</p>
                    </div>
                  </div>
                </div>
                <div style={{ padding: '10px 14px', background: '#0f172a', borderRadius: 8 }}>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    La latence inclut : retrieval ChromaDB + construction du contexte + appel Mistral Large + callback NestJS.
                  </p>
                </div>
              </SectionCard>
            </div>
          )}

          {/* ── Scores récents ──────────────────────────────────────────── */}
          {data.recentScores?.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <SectionCard title="Dernières évaluations" icon={<Activity size={16} />} color="#6366f1">
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #334155' }}>
                        {['Type', 'ID Réunion', 'Qualité', 'Fidélité', 'Similitude', 'Date'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentScores.slice(0, 8).map((s: any, i: number) => {
                        const quality = s.transcriptionOverallQuality ?? s.summaryFaithfulness ?? s.ragAnswerFaithfulness;
                        const c = qualityColor(quality);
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
                              {s.recordingId?.slice(0, 8) ?? s.chatId?.slice(0, 8) ?? '—'}…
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
