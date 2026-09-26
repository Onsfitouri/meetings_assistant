'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import {
  FlaskConical, ArrowLeft, Mic, FileText, Bot, Users, Activity,
  CheckCircle, AlertTriangle, Clock, RefreshCw, MessageSquare
} from 'lucide-react';

const pct = (v: number | null | undefined) =>
  v != null ? `${(v * 100).toFixed(1)}%` : '—';

const qualityColor = (v: number | null | undefined) => {
  if (v == null) return '#64748b';
  if (v >= 0.8) return '#10b981';
  if (v >= 0.6) return '#f59e0b';
  return '#ef4444';
};

const qualityLabel = (v: number | null | undefined) => {
  if (v == null) return 'Non évalué';
  if (v >= 0.8) return 'Excellent';
  if (v >= 0.6) return 'Bon';
  return 'À améliorer';
};

function ScoreRow({ label, value, tooltip }: { label: string; value: number | null; tooltip?: string }) {
  const c = qualityColor(value);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 0', borderBottom: '1px solid var(--border-subtle)',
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

function SectionCard({ title, icon, children, color = '#6366f1' }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; color?: string;
}) {
  return (
    <div style={{
      background: 'var(--bg-card)', border: '1px solid var(--border-color)',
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
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-main)' }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

export default function MeetingScoringDetailPage() {
  const params = useParams();
  const router = useRouter();
  const recordingId = params?.recordingId as string;

  const [scores, setScores] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchScores() {
      if (!recordingId) return;
      try {
        const res = await api.get(`/scoring/recording/${recordingId}`);
        setScores(res.data);
      } catch (err) {
        console.error('Failed to load recording scores:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchScores();
  }, [recordingId]);

  const transScore = scores.find(s => s.type === 'transcription');
  const sumScore = scores.find(s => s.type === 'summary');
  const ragScore = scores.find(s => s.type === 'rag');

  // Overall Score Calculation
  const overall = (() => {
    const vals = [
      transScore?.transcriptionOverallQuality,
      sumScore?.summaryFaithfulness,
      ragScore?.ragAnswerFaithfulness,
    ].filter(v => v != null) as number[];
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  })();

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-page)',
      padding: '32px',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      color: 'var(--text-main)',
    }}>
      {/* Back Button */}
      <button
        onClick={() => router.push('/dashboard/scoring')}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          background: 'var(--bg-card)', border: '1px solid var(--border-color)',
          color: 'var(--text-muted)', padding: '8px 16px', borderRadius: 10,
          fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 24,
          transition: 'all 0.2s',
        }}
        onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-main)')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
      >
        <ArrowLeft size={16} /> Retour au Dashboard Scoring
      </button>

      {/* Header */}
      <div style={{
        background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 20,
        padding: 28, marginBottom: 28, display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', flexWrap: 'wrap', gap: 20,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 14,
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 8px 24px #6366f130',
          }}>
            <FlaskConical size={26} color="white" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text-main)' }}>Rapport d'Évaluation IA Réunion</h1>
              {overall != null && (
                <span style={{
                  padding: '4px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700,
                  background: `${qualityColor(overall)}20`, color: qualityColor(overall),
                  border: `1px solid ${qualityColor(overall)}40`,
                }}>
                  {qualityLabel(overall)} ({pct(overall)})
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-sub)', fontFamily: 'monospace' }}>
              Recording ID: {recordingId}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ background: 'var(--bg-card-deep)', border: '1px solid var(--border-subtle)', padding: '10px 16px', borderRadius: 12, textAlign: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-sub)', display: 'block' }}>Juge LLM</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#6366f1' }}>Groq / LLaMA 3.1</span>
          </div>
          <div style={{ background: 'var(--bg-card-deep)', border: '1px solid var(--border-subtle)', padding: '10px 16px', borderRadius: 12, textAlign: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-sub)', display: 'block' }}>Embeddings</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#10b981' }}>Mistral Embed</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
          <div style={{ textAlign: 'center', color: 'var(--text-sub)' }}>
            <RefreshCw size={32} style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
            <p>Chargement des données de la réunion…</p>
          </div>
        </div>
      ) : scores.length === 0 ? (
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16,
          padding: 48, textAlign: 'center', color: 'var(--text-sub)',
        }}>
          <AlertTriangle size={48} style={{ marginBottom: 12, color: '#f59e0b' }} />
          <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-muted)' }}>Aucune évaluation disponible pour cette réunion</p>
          <p style={{ fontSize: 13 }}>Le scoring n'a pas encore été exécuté pour cet enregistrement.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>

          {/* Transcription & Diarisation */}
          {transScore ? (
            <SectionCard title="Transcription & Diarisation (ASR)" icon={<Mic size={18} />} color="#6366f1">
              <ScoreRow label="Fluidité (LLM-Judge)" value={transScore.transcriptionFluency} tooltip="Naturalité et continuité du texte transcrit" />
              <ScoreRow label="Complétude (LLM-Judge)" value={transScore.transcriptionCompleteness} tooltip="Proportion des paroles capturées" />
              <ScoreRow label="Cohérence" value={transScore.transcriptionCoherence} tooltip="Logique du discours transcrit" />
              <ScoreRow label="Qualité Globale ASR" value={transScore.transcriptionOverallQuality} tooltip="Score synthétique du juge" />

              <div style={{ marginTop: 16, padding: 12, background: 'var(--bg-card-deep)', border: '1px solid var(--border-subtle)', borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-sub)' }}>TTR (Richesse lexicale) :</span>
                  <strong style={{ color: 'var(--text-main)' }}>{pct(transScore.ttr)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-sub)' }}>Gini (Équilibre parole) :</span>
                  <strong style={{ color: 'var(--text-main)' }}>{transScore.speakerBalanceGini?.toFixed(3) ?? '—'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-sub)' }}>Nombre de Speakers :</span>
                  <strong style={{ color: 'var(--text-main)' }}>{transScore.speakersCount ?? '—'}</strong>
                </div>
              </div>
            </SectionCard>
          ) : (
            <SectionCard title="Transcription & Diarisation" icon={<Mic size={18} />} color="#64748b">
              <p style={{ color: '#64748b', fontSize: 13 }}>Non évalué</p>
            </SectionCard>
          )}

          {/* Résumé & Synthèse */}
          {sumScore ? (
            <SectionCard title="Résumé & Synthèse (ROUGE / Faithful)" icon={<FileText size={18} />} color="#10b981">
              <ScoreRow label="Fidélité au texte (Groq LLaMA 3)" value={sumScore.summaryFaithfulness} tooltip="Reflète fidèlement la source" />
              <ScoreRow label="Cohérence narrative" value={sumScore.summaryCoherence} tooltip="Structure logique du résumé" />
              <ScoreRow label="Couverture des sujets" value={sumScore.summaryCoverage} tooltip="Les sujets clés sont présents" />
              <ScoreRow label="ROUGE-1 Score (Unigrammes)" value={sumScore.rouge1F} tooltip="Chevauchement de mots uniques" />
              <ScoreRow label="ROUGE-2 Score (Bigrammes)" value={sumScore.rouge2F} tooltip="Chevauchement d'expressions de 2 mots consécutifs" />
              <ScoreRow label="ROUGE-L Score (LCS)" value={sumScore.rougeLF} tooltip="Plus longue sous-séquence commune" />
              <ScoreRow label="Similarité Sémantique (Mistral)" value={sumScore.semanticSimilarity} tooltip="Cosine similarity d'embeddings" />
            </SectionCard>
          ) : (
            <SectionCard title="Résumé & Synthèse" icon={<FileText size={18} />} color="#64748b">
              <p style={{ color: '#64748b', fontSize: 13 }}>Non évalué</p>
            </SectionCard>
          )}

          {/* RAG Assistant */}
          {ragScore ? (
            <SectionCard title="Performance RAG" icon={<Bot size={18} />} color="#f59e0b">
              <ScoreRow label="Fidélité des réponses RAG" value={ragScore.ragAnswerFaithfulness} tooltip="Reflète fidèlement les documents extraits sans hallucination" />
              <ScoreRow label="Pertinence du contexte" value={ragScore.ragContextRelevance} tooltip="Similarité sémantique entre la question et les fragments trouvés" />
              <ScoreRow label="Pertinence de la réponse" value={ragScore.ragAnswerRelevance} tooltip="Répond précisément à la requête utilisateur" />
              <ScoreRow label="Risque d'hallucination" value={ragScore.ragHallucinationRisk} tooltip="Probabilité d'invention d'informations" />
              <div style={{ marginTop: 16, padding: 12, background: 'var(--bg-card-deep)', border: '1px solid var(--border-subtle)', borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-sub)' }}>Sources analysées :</span>
                  <strong style={{ color: 'var(--text-main)' }}>{ragScore.ragSourcesCount ?? '—'} docs</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-sub)' }}>Latence RAG :</span>
                  <strong style={{ color: '#f59e0b' }}>{ragScore.ragLatencyMs ? `${Math.round(ragScore.ragLatencyMs)} ms` : '—'}</strong>
                </div>
              </div>
            </SectionCard>
          ) : (
            <SectionCard title="Performance RAG" icon={<Bot size={18} />} color="#64748b">
              <p style={{ color: '#64748b', fontSize: 13 }}>Non évalué pour cette réunion</p>
            </SectionCard>
          )}

          {/* Explication du Juge IA (Groq/LLaMA 3) */}
          {(transScore?.llmExplanation || sumScore?.llmExplanation || ragScore?.llmExplanation) && (
            <div style={{ gridColumn: '1 / -1' }}>
              <SectionCard title="Commentaires d'Évaluation — Juge IA (Groq / LLaMA 3.1)" icon={<MessageSquare size={18} />} color="#8b5cf6">
                <div style={{
                  background: 'var(--bg-card-deep)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 20,
                  display: 'flex', flexDirection: 'column', gap: 14,
                }}>
                  {ragScore?.llmExplanation && (
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        RAG Assistant
                      </span>
                      <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-main)', lineHeight: 1.6, fontStyle: 'italic' }}>
                        "{ragScore.llmExplanation}"
                      </p>
                    </div>
                  )}
                  {sumScore?.llmExplanation && (
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        Résumé & Synthèse
                      </span>
                      <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-main)', lineHeight: 1.6, fontStyle: 'italic' }}>
                        "{sumScore.llmExplanation}"
                      </p>
                    </div>
                  )}
                  {transScore?.llmExplanation && transScore.llmExplanation !== sumScore?.llmExplanation && (
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        Transcription ASR
                      </span>
                      <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-main)', lineHeight: 1.6, fontStyle: 'italic' }}>
                        "{transScore.llmExplanation}"
                      </p>
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
