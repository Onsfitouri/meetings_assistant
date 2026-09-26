import {
  Injectable,
  Logger,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AiScore, ScoreType } from './ai-score.entity';
import { CreateScoreDto } from './scoring.dto';
import { Recording } from '../recordings/recording.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/role.enum';

@Injectable()
export class ScoringService {
  private readonly logger = new Logger(ScoringService.name);

  constructor(
    @InjectRepository(AiScore)
    private scoreRepository: Repository<AiScore>,

    @InjectRepository(Recording)
    private recordingRepository: Repository<Recording>,

    @InjectRepository(Meeting)
    private meetingRepository: Repository<Meeting>,
  ) {}

  // ── Helpers ──────────────────────────────────────────────────────────────

  private avg(arr: number[]): number | null {
    const valid = arr.filter((v) => v !== null && v !== undefined && !isNaN(v));
    return valid.length
      ? parseFloat((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(4))
      : null;
  }

  private avgField(items: AiScore[], field: keyof AiScore): number | null {
    return this.avg(items.map((i) => i[field] as number));
  }

  private qualityBadge(
    score: number | null,
  ): 'excellent' | 'bon' | 'moyen' | 'na' {
    if (score == null) return 'na';
    if (score >= 0.8) return 'excellent';
    if (score >= 0.6) return 'bon';
    return 'moyen';
  }

  /**
   * Retourne les recordingIds accessibles par l'utilisateur.
   * Admin (+ optionnel teamId) → filtre par équipe.
   * TEAM_LEAD / EMPLOYEE → équipe de l'user uniquement.
   */
  private async getAccessibleRecordingIds(
    user: User,
    teamId?: string,
  ): Promise<string[] | null> {
    // null = pas de filtre (admin sans filtre d'équipe)
    if (user.role === UserRole.ADMIN && !teamId) return null;

    let whereTeamId: string | undefined;

    if (user.role === UserRole.ADMIN && teamId) {
      whereTeamId = teamId;
    } else if (user.team) {
      whereTeamId = user.team.id;
    } else {
      return []; // pas d'équipe → aucun accès
    }

    const recordings = await this.recordingRepository.find({
      where: { meeting: { team: { id: whereTeamId } } },
      relations: ['meeting', 'meeting.team'],
      select: ['id'],
    });

    return recordings.map((r) => r.id);
  }

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  async saveScores(dto: CreateScoreDto): Promise<AiScore> {
    const entity = this.scoreRepository.create({
      type: dto.type,
      recordingId: dto.recordingId,
      chatId: dto.chatId,
      computationDurationMs: dto.computationDurationMs,
    });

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

    const di = dto.scores?.diarization;
    if (di && !di.error) {
      entity.speakersCount = di.speakers_count;
      entity.speakerBalanceGini = di.speaker_balance_gini;
      entity.avgSegmentDuration = di.avg_segment_duration;
      entity.totalSegments = di.total_segments;
      entity.speakerRatios = di.speaker_ratios;
    }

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

  // ── Lecture unitaire ──────────────────────────────────────────────────────

  async getByRecording(recordingId: string, user: User): Promise<AiScore[]> {
    // Vérification d'accès : admin ou membre de l'équipe de la réunion
    if (user.role !== UserRole.ADMIN) {
      const accessibleIds = await this.getAccessibleRecordingIds(user);
      if (accessibleIds !== null && !accessibleIds.includes(recordingId)) {
        throw new ForbiddenException('Accès refusé à cette réunion');
      }
    }
    return this.scoreRepository.find({
      where: { recordingId },
      order: { createdAt: 'DESC' },
    });
  }

  async getByChat(chatId: string): Promise<AiScore | null> {
    return this.scoreRepository.findOne({
      where: { chatId, type: ScoreType.RAG },
      order: { createdAt: 'DESC' },
    });
  }

  // ── Dashboard scopé par utilisateur ──────────────────────────────────────

  /**
   * Dashboard agrégé :
   * - Admin sans filtre  → toutes les réunions
   * - Admin + teamId     → réunions de cette équipe uniquement
   * - TEAM_LEAD/EMPLOYEE → réunions de leur équipe uniquement
   */
  async getDashboardForUser(user: User, teamId?: string): Promise<any> {
    const accessibleIds = await this.getAccessibleRecordingIds(user, teamId);

    let allScores: AiScore[];

    if (accessibleIds === null) {
      // Admin sans filtre → tout
      allScores = await this.scoreRepository.find({
        order: { createdAt: 'DESC' },
        take: 200,
      });
    } else if (accessibleIds.length === 0) {
      allScores = [];
    } else {
      allScores = await this.scoreRepository.find({
        where: [{ recordingId: In(accessibleIds) }, { type: ScoreType.RAG }],
        order: { createdAt: 'DESC' },
        take: 200,
      });
    }

    return this.buildDashboard(allScores);
  }

  private buildDashboard(allScores: AiScore[]) {
    const transcriptionScores = allScores.filter(
      (s) => s.type === ScoreType.TRANSCRIPTION,
    );
    const summaryScores = allScores.filter((s) => s.type === ScoreType.SUMMARY);
    const ragScores = allScores.filter((s) => s.type === ScoreType.RAG);

    const timeline = allScores
      .slice(0, 30)
      .reverse()
      .map((s) => ({
        date: s.createdAt,
        type: s.type,
        overallQuality:
          s.transcriptionOverallQuality ||
          s.summaryFaithfulness ||
          s.ragAnswerFaithfulness,
      }));

    return {
      totals: {
        transcriptions: transcriptionScores.length,
        summaries: summaryScores.length,
        ragChats: ragScores.length,
      },
      transcription: {
        avgTtr: this.avgField(transcriptionScores, 'ttr'),
        avgOverallQuality: this.avgField(
          transcriptionScores,
          'transcriptionOverallQuality',
        ),
        avgFluency: this.avgField(transcriptionScores, 'transcriptionFluency'),
        avgCompleteness: this.avgField(
          transcriptionScores,
          'transcriptionCompleteness',
        ),
        avgCoherence: this.avgField(
          transcriptionScores,
          'transcriptionCoherence',
        ),
        avgSpeakersCount: this.avgField(transcriptionScores, 'speakersCount'),
        avgGini: this.avgField(transcriptionScores, 'speakerBalanceGini'),
      },
      summary: {
        avgRouge1: this.avgField(summaryScores, 'rouge1F'),
        avgRouge2: this.avgField(summaryScores, 'rouge2F'),
        avgRougeL: this.avgField(summaryScores, 'rougeLF'),
        avgSemanticSimilarity: this.avgField(
          summaryScores,
          'semanticSimilarity',
        ),
        avgFaithfulness: this.avgField(summaryScores, 'summaryFaithfulness'),
        avgCoherence: this.avgField(summaryScores, 'summaryCoherence'),
        avgCoverage: this.avgField(summaryScores, 'summaryCoverage'),
        avgConciseness: this.avgField(summaryScores, 'summaryConciseness'),
        avgKeyPointsRelevance: this.avgField(
          summaryScores,
          'keyPointsRelevance',
        ),
      },
      rag: {
        avgContextRelevance: this.avgField(ragScores, 'ragContextRelevance'),
        avgAnswerFaithfulness: this.avgField(
          ragScores,
          'ragAnswerFaithfulness',
        ),
        avgAnswerRelevance: this.avgField(ragScores, 'ragAnswerRelevance'),
        avgHallucinationRisk: this.avgField(ragScores, 'ragHallucinationRisk'),
        avgLatencyMs: this.avgField(ragScores, 'ragLatencyMs'),
      },
      timeline,
      recentScores: allScores.slice(0, 10),
    };
  }

  // ── Liste des réunions de l'user avec badges IA ───────────────────────────

  /**
   * Retourne la liste des réunions accessibles par l'utilisateur,
   * enrichie d'un badge IA synthétique par réunion.
   * Utilisé pour l'onglet "Mes Réunions" du dashboard.
   */
  async getUserRecordingsSummary(user: User): Promise<any[]> {
    const accessibleIds = await this.getAccessibleRecordingIds(user);

    // Récupère les recordings avec leur meeting
    let recordings: Recording[];
    if (accessibleIds === null) {
      recordings = await this.recordingRepository.find({
        relations: ['meeting'],
        order: { createdAt: 'DESC' },
        take: 100,
      });
    } else if (accessibleIds.length === 0) {
      return [];
    } else {
      recordings = await this.recordingRepository.find({
        where: { id: In(accessibleIds) },
        relations: ['meeting'],
        order: { createdAt: 'DESC' },
        take: 100,
      });
    }

    // Pour chaque recording, récupère les scores les plus récents
    const result = await Promise.all(
      recordings.map(async (rec) => {
        const scores = await this.scoreRepository.find({
          where: { recordingId: rec.id },
          order: { createdAt: 'DESC' },
        });

        const transScore = scores.find(
          (s) => s.type === ScoreType.TRANSCRIPTION,
        );
        const sumScore = scores.find((s) => s.type === ScoreType.SUMMARY);
        const ragScore = scores.find((s) => s.type === ScoreType.RAG);

        // Score synthétique pour le badge
        const keyScores = [
          transScore?.transcriptionOverallQuality,
          sumScore?.summaryFaithfulness,
          ragScore?.ragAnswerFaithfulness,
        ].filter((v) => v != null);

        const overallScore =
          keyScores.length > 0
            ? parseFloat(
                (
                  keyScores.reduce((a, b) => a + b, 0) / keyScores.length
                ).toFixed(3),
              )
            : null;

        return {
          recordingId: rec.id,
          meetingId: rec.meeting?.id ?? null,
          meetingTitle: rec.meeting?.title ?? 'Réunion sans titre',
          meetingDate: rec.meeting?.startTime ?? rec.createdAt,
          platform: rec.meeting?.platform ?? null,
          status: rec.status,
          // Scores clés
          transcriptionQuality: transScore?.transcriptionOverallQuality ?? null,
          transcriptionFluency: transScore?.transcriptionFluency ?? null,
          speakersCount: transScore?.speakersCount ?? null,
          gini: transScore?.speakerBalanceGini ?? null,
          ttr: transScore?.ttr ?? null,
          rougeL: sumScore?.rougeLF ?? null,
          rouge1: sumScore?.rouge1F ?? null,
          semanticSimilarity: sumScore?.semanticSimilarity ?? null,
          summaryFaithfulness: sumScore?.summaryFaithfulness ?? null,
          ragFaithfulness: ragScore?.ragAnswerFaithfulness ?? null,
          ragRelevance: ragScore?.ragAnswerRelevance ?? null,
          hallucinationRisk: ragScore?.ragHallucinationRisk ?? null,
          ragLatencyMs: ragScore?.ragLatencyMs ?? null,
          // Synthèse
          overallScore,
          badge: this.qualityBadge(overallScore),
          hasTranscriptionScore: !!transScore,
          hasSummaryScore: !!sumScore,
          hasRagScore: !!ragScore,
          scoredAt: scores[0]?.createdAt ?? null,
        };
      }),
    );

    return result;
  }

  // ── Liste des équipes (pour le filtre admin) ──────────────────────────────

  /**
   * Retourne toutes les équipes avec leur nombre de réunions scorées.
   * Réservé à l'admin pour le sélecteur de filtre.
   */
  async getTeamsForFilter(): Promise<any[]> {
    const meetings = await this.meetingRepository.find({
      relations: ['team'],
      select: ['id', 'title'],
    });

    const teamMap = new Map<
      string,
      { id: string; name: string; meetingCount: number }
    >();
    for (const m of meetings) {
      if (!m.team) continue;
      const existing = teamMap.get(m.team.id);
      if (existing) {
        existing.meetingCount++;
      } else {
        teamMap.set(m.team.id, {
          id: m.team.id,
          name: m.team.name,
          meetingCount: 1,
        });
      }
    }

    return Array.from(teamMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  // ── Trigger manuel ────────────────────────────────────────────────────────

  async triggerScoring(
    recordingId: string,
    type: 'transcription' | 'summary',
  ): Promise<{ queued: boolean }> {
    this.logger.log(
      `Manual scoring trigger: ${type} for recording ${recordingId}`,
    );
    return { queued: true };
  }
}
