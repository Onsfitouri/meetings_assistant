import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum ScoreType {
  TRANSCRIPTION = 'transcription',
  SUMMARY = 'summary',
  RAG = 'rag',
}

@Entity('ai_scores')
@Index(['recordingId'])
@Index(['chatId'])
@Index(['type'])
export class AiScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: ScoreType })
  type: ScoreType;

  /** ID de l'enregistrement (null pour les scores RAG sans recording) */
  @Column({ nullable: true })
  recordingId: string;

  /** ID du chat RAG (null pour les scores transcription/summary) */
  @Column({ nullable: true })
  chatId: string;

  // ── Scores Transcription ─────────────────────────────────────────────────
  /** Type-Token Ratio (richesse lexicale) */
  @Column({ type: 'float', nullable: true })
  ttr: number;

  /** Real-Time Factor (durée traitement / durée audio) */
  @Column({ type: 'float', nullable: true })
  rtf: number;

  /** LLM Judge – Fluidité de la transcription (0-1) */
  @Column({ type: 'float', nullable: true })
  transcriptionFluency: number;

  /** LLM Judge – Complétude (0-1) */
  @Column({ type: 'float', nullable: true })
  transcriptionCompleteness: number;

  /** LLM Judge – Cohérence (0-1) */
  @Column({ type: 'float', nullable: true })
  transcriptionCoherence: number;

  /** LLM Judge – Qualité globale (0-1) */
  @Column({ type: 'float', nullable: true })
  transcriptionOverallQuality: number;

  // ── Scores Diarisation ───────────────────────────────────────────────────
  /** Nombre de speakers détectés */
  @Column({ type: 'int', nullable: true })
  speakersCount: number;

  /** Indice de Gini (équilibre de parole : 0=équitable, 1=monopole) */
  @Column({ type: 'float', nullable: true })
  speakerBalanceGini: number;

  /** Durée moyenne des segments (secondes) */
  @Column({ type: 'float', nullable: true })
  avgSegmentDuration: number;

  /** Nombre total de segments */
  @Column({ type: 'int', nullable: true })
  totalSegments: number;

  /** Ratios de parole par speaker (JSON) */
  @Column({ type: 'jsonb', nullable: true })
  speakerRatios: Record<string, number>;

  // ── Scores Résumé ────────────────────────────────────────────────────────
  /** ROUGE-1 F-measure */
  @Column({ type: 'float', nullable: true })
  rouge1F: number;

  /** ROUGE-2 F-measure */
  @Column({ type: 'float', nullable: true })
  rouge2F: number;

  /** ROUGE-L F-measure */
  @Column({ type: 'float', nullable: true })
  rougeLF: number;

  /** Similarité sémantique via Mistral Embeddings (remplace BERTScore) */
  @Column({ type: 'float', nullable: true })
  semanticSimilarity: number;

  /** Taux de compression (len_résumé / len_transcription) */
  @Column({ type: 'float', nullable: true })
  compressionRatio: number;

  /** LLM Judge – Fidélité du résumé (0-1) */
  @Column({ type: 'float', nullable: true })
  summaryFaithfulness: number;

  /** LLM Judge – Cohérence du résumé (0-1) */
  @Column({ type: 'float', nullable: true })
  summaryCoherence: number;

  /** LLM Judge – Couverture des sujets (0-1) */
  @Column({ type: 'float', nullable: true })
  summaryCoverage: number;

  /** LLM Judge – Concision du résumé (0-1) */
  @Column({ type: 'float', nullable: true })
  summaryConciseness: number;

  /** LLM Judge – Pertinence des points clés (0-1) */
  @Column({ type: 'float', nullable: true })
  keyPointsRelevance: number;

  /** Nombre de points clés générés */
  @Column({ type: 'int', nullable: true })
  keyPointsCount: number;

  /** Nombre de décisions extraites */
  @Column({ type: 'int', nullable: true })
  decisionsCount: number;

  // ── Scores RAG ───────────────────────────────────────────────────────────
  /** Pertinence du contexte récupéré vs la question (cosine similarity) */
  @Column({ type: 'float', nullable: true })
  ragContextRelevance: number;

  /** LLM Judge – Fidélité de la réponse aux sources (0-1) */
  @Column({ type: 'float', nullable: true })
  ragAnswerFaithfulness: number;

  /** LLM Judge – Pertinence de la réponse à la question (0-1) */
  @Column({ type: 'float', nullable: true })
  ragAnswerRelevance: number;

  /** LLM Judge – Risque d'hallucination (0-1, faible=bien) */
  @Column({ type: 'float', nullable: true })
  ragHallucinationRisk: number;

  /** Nombre de sources récupérées */
  @Column({ type: 'int', nullable: true })
  ragSourcesCount: number;

  /** Latence end-to-end en ms */
  @Column({ type: 'int', nullable: true })
  ragLatencyMs: number;

  // ── Méta ─────────────────────────────────────────────────────────────────
  /** Explication textuelle du LLM Judge */
  @Column({ type: 'text', nullable: true })
  llmExplanation: string;

  /** Durée de calcul du scoring (ms) */
  @Column({ type: 'int', nullable: true })
  computationDurationMs: number;

  @CreateDateColumn()
  createdAt: Date;
}
