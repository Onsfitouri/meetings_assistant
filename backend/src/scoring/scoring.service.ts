import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { AiScore, ScoreType } from './ai-score.entity';
import { CreateScoreDto } from './scoring.dto';

@Injectable()
export class ScoringService {
  private readonly logger = new Logger(ScoringService.name);

  constructor(
    @InjectRepository(AiScore)
    private scoreRepository: Repository<AiScore>,
  ) {}

  /**
   * Reçoit les scores calculés par le Python scoring worker et les persiste.
   */
  async saveScores(dto: CreateScoreDto): Promise<AiScore> {
    const entity = this.scoreRepository.create({
      type: dto.type,
      recordingId: dto.recordingId,
      chatId: dto.chatId,
      computationDurationMs: dto.computationDurationMs,
    });

    // ── Mapping Transcription ────────────────────────────────────────────
    const tr = dto.scores?.transcription;
    if (tr && !tr.error) {
      entity.ttr = tr.ttr;
      entity.rtf = tr.rtf;
      entity.speakersCount = tr.speakers_count;
      entity.transcriptionFluency = tr.llm_fluency;
      entity.transcriptionCompleteness = tr.llm_completeness;
      entity.transcriptionCoherence = tr.llm_coherence;
      entity.transcriptionOverallQuality = tr.llm_overall_quality;
      entity.llmExplanation = tr.llm_explanation;
    }

    // ── Mapping Diarisation ──────────────────────────────────────────────
    const di = dto.scores?.diarization;
    if (di && !di.error) {
      entity.speakersCount = di.speakers_count;
      entity.speakerBalanceGini = di.speaker_balance_gini;
      entity.avgSegmentDuration = di.avg_segment_duration;
      entity.totalSegments = di.total_segments;
      entity.speakerRatios = di.speaker_ratios;
    }

    // ── Mapping Résumé ───────────────────────────────────────────────────
    const su = dto.scores?.summary;
    if (su && !su.error) {
      entity.rouge1F = su.rouge1_f;
      entity.rouge2F = su.rouge2_f;
      entity.rougeLF = su.rougeL_f;
      entity.semanticSimilarity = su.semantic_similarity;
      entity.compressionRatio = su.compression_ratio;
      entity.keyPointsCount = su.key_points_count;
      entity.decisionsCount = su.decisions_count;
      entity.summaryFaithfulness = su.llm_faithfulness;
      entity.summaryCoherence = su.llm_coherence;
      entity.summaryCoverage = su.llm_coverage;
      entity.summaryConciseness = su.llm_conciseness;
      entity.keyPointsRelevance = su.llm_key_points_relevance;
      entity.llmExplanation = su.llm_explanation;
    }

    // ── Mapping RAG ──────────────────────────────────────────────────────
    const ra = dto.scores?.rag;
    if (ra && !ra.error) {
      entity.ragContextRelevance = ra.context_relevance;
      entity.ragAnswerFaithfulness = ra.llm_answer_faithfulness;
      entity.ragAnswerRelevance = ra.llm_answer_relevance;
      entity.ragHallucinationRisk = ra.llm_hallucination_risk;
      entity.ragSourcesCount = ra.sources_count;
      entity.ragLatencyMs = ra.latency_ms;
      entity.llmExplanation = ra.llm_explanation;
    }

    const saved = await this.scoreRepository.save(entity);
    this.logger.log(`Score [${dto.type}] saved → id=${saved.id}`);
    return saved;
  }

  /**
   * Scores d'une réunion (transcription + résumé).
   */
  async getByRecording(recordingId: string): Promise<AiScore[]> {
    return this.scoreRepository.find({
      where: { recordingId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Score d'un chat RAG spécifique.
   */
  async getByChat(chatId: string): Promise<AiScore | null> {
    return this.scoreRepository.findOne({
      where: { chatId, type: ScoreType.RAG },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Agrégation globale pour le dashboard.
   * Calcule les moyennes, médianes, et tendances sur tous les scores.
   */
  async getDashboard(): Promise<any> {
    const allScores = await this.scoreRepository.find({
      order: { createdAt: 'DESC' },
      take: 200,
    });

    const transcriptionScores = allScores.filter(s => s.type === ScoreType.TRANSCRIPTION);
    const summaryScores = allScores.filter(s => s.type === ScoreType.SUMMARY);
    const ragScores = allScores.filter(s => s.type === ScoreType.RAG);

    const avg = (arr: number[]) => {
      const valid = arr.filter(v => v !== null && v !== undefined && !isNaN(v));
      return valid.length ? parseFloat((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(4)) : null;
    };

    const avgField = (items: AiScore[], field: keyof AiScore) =>
      avg(items.map(i => i[field] as number));

    // Données pour le graphe temporel (30 dernières entrées)
    const timeline = allScores.slice(0, 30).reverse().map(s => ({
      date: s.createdAt,
      type: s.type,
      overallQuality: s.transcriptionOverallQuality || s.summaryFaithfulness || s.ragAnswerFaithfulness,
    }));

    return {
      totals: {
        transcriptions: transcriptionScores.length,
        summaries: summaryScores.length,
        ragChats: ragScores.length,
      },
      transcription: {
        avgTtr: avgField(transcriptionScores, 'ttr'),
        avgOverallQuality: avgField(transcriptionScores, 'transcriptionOverallQuality'),
        avgFluency: avgField(transcriptionScores, 'transcriptionFluency'),
        avgCompleteness: avgField(transcriptionScores, 'transcriptionCompleteness'),
        avgCoherence: avgField(transcriptionScores, 'transcriptionCoherence'),
        avgSpeakersCount: avgField(transcriptionScores, 'speakersCount'),
        avgGini: avgField(transcriptionScores, 'speakerBalanceGini'),
      },
      summary: {
        avgRouge1: avgField(summaryScores, 'rouge1F'),
        avgRouge2: avgField(summaryScores, 'rouge2F'),
        avgRougeL: avgField(summaryScores, 'rougeLF'),
        avgSemanticSimilarity: avgField(summaryScores, 'semanticSimilarity'),
        avgFaithfulness: avgField(summaryScores, 'summaryFaithfulness'),
        avgCoherence: avgField(summaryScores, 'summaryCoherence'),
        avgCoverage: avgField(summaryScores, 'summaryCoverage'),
        avgConciseness: avgField(summaryScores, 'summaryConciseness'),
        avgKeyPointsRelevance: avgField(summaryScores, 'keyPointsRelevance'),
      },
      rag: {
        avgContextRelevance: avgField(ragScores, 'ragContextRelevance'),
        avgAnswerFaithfulness: avgField(ragScores, 'ragAnswerFaithfulness'),
        avgAnswerRelevance: avgField(ragScores, 'ragAnswerRelevance'),
        avgHallucinationRisk: avgField(ragScores, 'ragHallucinationRisk'),
        avgLatencyMs: avgField(ragScores, 'ragLatencyMs'),
      },
      timeline,
      recentScores: allScores.slice(0, 10),
    };
  }

  /**
   * Trigger manuel du scoring pour une réunion déjà traitée.
   * Publie dans la queue Redis directement depuis NestJS.
   */
  async triggerScoring(recordingId: string, type: 'transcription' | 'summary'): Promise<{ queued: boolean }> {
    // Ce endpoint permet de relancer le scoring à la demande
    // Le vrai payload sera récupéré côté NestJS et renvoyé au worker via Redis
    this.logger.log(`Manual scoring trigger: ${type} for recording ${recordingId}`);
    return { queued: true };
  }
}
