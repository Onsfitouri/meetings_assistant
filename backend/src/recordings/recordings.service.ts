import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Recording, RecordingStatus } from './recording.entity';
import { TranscriptSegment } from './transcript-segment.entity';
import { Meeting, MeetingStatus } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/role.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notification.entity';
import { PaginationDto, PaginatedResult, paginate } from '../common/dto/pagination.dto';

import { SettingsService } from '../settings/settings.service';

@Injectable()
export class RecordingsService {
    private readonly logger = new Logger(RecordingsService.name);
    constructor(
        @InjectRepository(Recording)
        private recordingRepository: Repository<Recording>,

        @InjectRepository(TranscriptSegment)
        private segmentRepository: Repository<TranscriptSegment>,

        @InjectQueue('transcription')
        private transcriptionQueue: Queue,

        @InjectQueue('summary')
        private summaryQueue: Queue,

        @InjectQueue('semantic')
        private semanticQueue: Queue,

        @InjectQueue('vectorize')
        private vectorizeQueue: Queue,

        private notificationsService: NotificationsService,
        private settingsService: SettingsService,
    ) { }

    async createFromWebhook(sessionId: string, minioUrl: string, objectKey: string, meetingId?: string): Promise<Recording> {
        // --- NEW: Check for duplicates first ---
        const existing = await this.recordingRepository.findOne({ where: { sessionId } });
        if (existing) {
            this.logger.log(`Recording for session ${sessionId} already exists, skipping creation.`);
            return existing;
        }

        // Sauvegarder en base
        const recording = this.recordingRepository.create({
            sessionId,
            minioUrl,
            status: RecordingStatus.UPLOADED,
            meeting: meetingId ? { id: meetingId } : undefined
        });
        await this.recordingRepository.save(recording);

        // Vérifier si la transcription automatique est activée dans les paramètres DB
        const globalSettings = await this.settingsService.findAll();
        const autoTranscribeSetting = globalSettings.find(s => s.key === 'autoTranscribe');
        const isAutoTranscribeEnabled = autoTranscribeSetting ? autoTranscribeSetting.value !== 'false' : true;

        if (isAutoTranscribeEnabled) {
            try {
                await this.transcriptionQueue.add('transcribe', {
                    recordingId: recording.id,
                    sessionId,
                    minioUrl,
                    objectKey,
                }, {
                    jobId: `transcribe-${recording.id}`,
                    timeout: 15 * 60 * 1000,
                    attempts: 1
                });
                this.logger.log(`Recording ${recording.id} queued for transcription automatically`);
            } catch (err) {
                this.logger.warn(`Redis unavailable – transcription job not queued: ${err.message}`);
            }
        } else {
            this.logger.log(`Auto-transcription disabled in Settings — Recording ${recording.id} saved as UPLOADED for manual trigger`);
        }

        return recording;
    }

    async updateStatus(id: string, status: RecordingStatus): Promise<void> {
        await this.recordingRepository.update(id, { status });
    }

    async updateTranscription(id: string, transcription: string, speakers?: string[], diarization?: any): Promise<void> {
        this.logger.log(`[DEBUG] Received transcription update for recording ${id}`);
        this.logger.log(`[DEBUG] Diarization type: ${typeof diarization}, isArray: ${Array.isArray(diarization)}`);

        // Parse diarization early to get duration
        let segmentsToSave = diarization;
        if (typeof diarization === 'string') {
            try {
                segmentsToSave = JSON.parse(diarization);
            } catch (e) {
                this.logger.error(`Failed to parse diarization string: ${e.message}`);
                segmentsToSave = [];
            }
        }

        // Calculate duration from the last segment
        let duration = 0;
        if (segmentsToSave && Array.isArray(segmentsToSave) && segmentsToSave.length > 0) {
            const lastSegment = segmentsToSave[segmentsToSave.length - 1];
            duration = Math.floor(lastSegment.end || 0);
        }

        // 1. Update recording status and basic info
        await this.recordingRepository.update(id, {
            transcription,
            speakers: speakers ? JSON.stringify(speakers) : undefined,
            diarization: diarization ? (typeof diarization === 'string' ? diarization : JSON.stringify(diarization)) : undefined,
            status: RecordingStatus.TRANSCRIBED,
            duration: duration > 0 ? duration : undefined,
        });

        // Fetch recording with meeting to get metadata and chat history
        let recordingWithMeeting;
        try {
            recordingWithMeeting = await this.recordingRepository.findOne({
                where: { id },
                relations: ['meeting'],
            });
        } catch (e) {
            this.logger.warn(`Could not fetch meeting relation for recording ${id}`);
        }

        // 2. Save granular segments
        if (segmentsToSave && Array.isArray(segmentsToSave) && segmentsToSave.length > 0) {
            try {
                // Clear existing segments (essential for re-processing)
                await this.segmentRepository.delete({ recordingId: id });

                const entities = segmentsToSave.map(seg => ({
                    recordingId: id,
                    speaker: seg.speaker || 'Inconnu',
                    startTime: seg.start || 0,
                    endTime: seg.end || 0,
                    text: seg.text || '',
                }));

                await this.segmentRepository.save(entities);
                this.logger.log(`[SUCCESS] Saved ${entities.length} transcript segments for recording ${id}`);
            } catch (err) {
                this.logger.error(`Error saving transcript segments: ${err.message}`);
            }
        } else {
            this.logger.warn(`No segments found in diarization payload for recording ${id}`);
        }

        // 3. Trigger AI Pipeline (Vectorization, Summary, Semantic Analysis)
        if (recordingWithMeeting) {
            await this.queueAIPipeline(recordingWithMeeting, segmentsToSave);
        }
    }

    private async queueAIPipeline(recording: Recording, segmentsToSave: any[]): Promise<void> {
        const id = recording.id;
        
        // Fetch recording with meeting to get metadata and chat history
        let recordingWithMeeting;
        try {
            recordingWithMeeting = await this.recordingRepository.findOne({
                where: { id },
                relations: ['meeting'],
            });
        } catch (e) {
            this.logger.warn(`Could not fetch meeting relation for recording ${id} in queueAIPipeline`);
            return;
        }

        if (!recordingWithMeeting) {
            this.logger.warn(`Recording ${id} not found in queueAIPipeline`);
            return;
        }

        const speakers = recordingWithMeeting.speakers ? JSON.parse(recordingWithMeeting.speakers) : [];

        // 1. Trigger Vectorization for RAG (Transcripts + Chat)
        try {
            const meetingMetadata = {
                meetingTitle: recordingWithMeeting.meeting?.title || 'Réunion sans titre',
                meetingDate: recordingWithMeeting.meeting?.startTime 
                    ? new Date(recordingWithMeeting.meeting.startTime).toISOString().split('T')[0] 
                    : new Date().toISOString().split('T')[0],
                participantsCount: speakers ? speakers.length : 0,
            };

            let chatSegments: { speaker: string; start: number; end: number; text: string }[] = [];
            if (recordingWithMeeting.meeting?.chatHistory) {
                try {
                    const chatMsgs = typeof recordingWithMeeting.meeting.chatHistory === 'string' 
                        ? JSON.parse(recordingWithMeeting.meeting.chatHistory) 
                        : recordingWithMeeting.meeting.chatHistory;
                    if (Array.isArray(chatMsgs)) {
                        chatSegments = chatMsgs.map(msg => ({
                            speaker: msg.speaker || 'Inconnu',
                            start: 0,
                            end: 0,
                            text: `[MESSAGE ÉCRIT DANS LE CHAT] : ${msg.text}`
                        }));
                    }
                } catch(e) {
                    this.logger.error(`Error parsing chat history in queueAIPipeline: ${e.message}`);
                }
            }

            // Normalize segment format (handles both frontend/raw and DB segment object models)
            const mappedAudioSegments = (segmentsToSave || []).map(seg => ({
                speaker: seg.speaker || 'Inconnu',
                start: seg.start !== undefined ? seg.start : (seg.startTime || 0),
                end: seg.end !== undefined ? seg.end : (seg.endTime || 0),
                text: seg.text || ''
            }));

            const allSegmentsToVectorize = [...mappedAudioSegments, ...chatSegments];

            if (allSegmentsToVectorize.length > 0) {
                await this.vectorizeQueue.add('vectorize', { 
                    recordingId: id, 
                    segments: allSegmentsToVectorize,
                    chatHistory: recordingWithMeeting.meeting?.chatHistory || '',
                    ...meetingMetadata
                });
                this.logger.log(`Recording ${id} queued for vectorization (RAG) with ${allSegmentsToVectorize.length} total segments (Audio: ${mappedAudioSegments.length}, Chat: ${chatSegments.length}).`);
            } else {
                this.logger.log(`No segments (audio or chat) to vectorize for recording ${id}.`);
            }
        } catch (err) {
            this.logger.warn(`Redis unavailable – vectorization job not queued: ${err.message}`);
        }

        // 2. Publier dans les queues summary/semantic
        try {
            const chatHistory = recordingWithMeeting.meeting?.chatHistory;
            const transcription = recordingWithMeeting.transcription;
            if (transcription) {
                await this.summaryQueue.add('summarize', { recordingId: id, transcription, chatHistory });
                await this.semanticQueue.add('analyze', { recordingId: id, transcription, chatHistory });
                this.logger.log(`Recording ${id} queued for summary/semantic analysis.`);
            } else {
                this.logger.warn(`No transcription text available to summarize/analyze for recording ${id}`);
            }
        } catch (err) {
            this.logger.warn(`Redis unavailable – summary/semantic jobs not queued: ${err.message}`);
        }
    }

    async findAll(user?: User, pagination?: PaginationDto): Promise<PaginatedResult<Recording>> {
        const page = pagination?.page ?? 1;
        const limit = pagination?.limit ?? 10;
        const skip = (page - 1) * limit;

        // Si pas d'utilisateur (appel interne) ou admin : on voit tout
        if (!user || user.role === UserRole.ADMIN) {
            const [data, total] = await this.recordingRepository.findAndCount({
                relations: ['meeting', 'meeting.team'],
                order: { createdAt: 'DESC' },
                skip,
                take: limit,
            });
            return paginate(data, total, page, limit);
        }

        // Employé / Team Lead : voit uniquement les recordings de son équipe
        if (user.team) {
            const [data, total] = await this.recordingRepository.findAndCount({
                where: { meeting: { team: { id: user.team.id } } },
                relations: ['meeting', 'meeting.team'],
                order: { createdAt: 'DESC' },
                skip,
                take: limit,
            });
            return paginate(data, total, page, limit);
        }

        return paginate([], 0, page, limit);
    }

    async search(query: string, user: User): Promise<Recording[]> {
        // On récupère tous les IDs autorisés sans limite de pagination (la recherche est filtrée par pertinence)
        const allowedIds = await this.getAllowedIds(user);

        if (allowedIds.length === 0) return [];

        // Recherche par mot-clé (Full-Text Search)
        return this.recordingRepository.createQueryBuilder('recording')
            .leftJoinAndSelect('recording.meeting', 'meeting')
            .where('recording.id IN (:...ids)', { ids: allowedIds })
            .andWhere('recording.transcription ILIKE :query', { query: `%${query}%` })
            .orderBy('recording.createdAt', 'DESC')
            .getMany();
    }

    /** Méthode interne : récupère tous les IDs des recordings accessibles (sans pagination) */
    private async getAllowedIds(user?: User): Promise<string[]> {
        if (!user || user.role === UserRole.ADMIN) {
            const all = await this.recordingRepository.find({ select: ['id'] });
            return all.map(r => r.id);
        }
        if (user.team) {
            const all = await this.recordingRepository.find({
                where: { meeting: { team: { id: user.team.id } } },
                select: ['id'],
            });
            return all.map(r => r.id);
        }
        return [];
    }


    async findOne(id: string, user: User): Promise<Recording> {
        const recording = await this.recordingRepository.findOne({
            where: { id },
            relations: ['segments', 'meeting', 'meeting.team'],
            order: {
                segments: {
                    startTime: 'ASC'
                }
            }
        });

        if (!recording) {
            throw new NotFoundException(`Recording #${id} not found`);
        }

        // Vérification des droits d'accès
        const isAdmin = user.role === UserRole.ADMIN;
        const isTeamMember = user.team && recording.meeting?.team && user.team.id === recording.meeting.team.id;
        
        if (!isAdmin && !isTeamMember) {
            throw new ForbiddenException('Vous n\'avez pas accès à cet enregistrement');
        }

        return recording;
    }

    async updateSummary(id: string, summary: any): Promise<void> {
        await this.recordingRepository.update(id, {
            summary: JSON.stringify(summary),
            status: RecordingStatus.COMPLETED,
        });

        console.log(`Summary saved for recording: ${id}`);
        // On récupère l'enregistrement pour trouver l'ID de la réunion liée
        const recording = await this.recordingRepository.findOne({
            where: { id },
            relations: ['meeting'] // On charge la relation
        });

        if (recording?.meeting) {
            // On récupère un repository pour la Meeting (sans injecter tout le service pour éviter les boucles)
            const meetingRepo = this.recordingRepository.manager.getRepository(Meeting);

            await meetingRepo.update(recording.meeting.id, {
                status: MeetingStatus.PROCESSED
            });

            this.logger.log(`Meeting ${recording.meeting.id} status updated to PROCESSED`);

            // 📬 Créer les notifications meeting_transcribed
            const meeting = await meetingRepo.findOne({
                where: { id: recording.meeting.id },
                relations: ['organizer', 'participants'],
            });

            if (meeting) {
                const recipientIds = new Set<string>();

                // Ajouter l'organisateur
                if (meeting.organizer) {
                    recipientIds.add(meeting.organizer.id);
                }

                // Ajouter les participants
                if (meeting.participants && meeting.participants.length > 0) {
                    meeting.participants.forEach((p) => recipientIds.add(p.id));
                }

                // Créer une notification pour chaque destinataire si ses préférences l'autorisent
                for (const userId of recipientIds) {
                    try {
                        const userPrefs = await this.settingsService.getUserPrefs(userId);
                        const isInAppAllowed = userPrefs.inAppAlerts !== 'false';

                        if (isInAppAllowed) {
                            await this.notificationsService.create(userId, {
                                title: `Transcription disponible : ${meeting.title}`,
                                message: `La transcription et l'analyse IA de la réunion "${meeting.title}" sont maintenant disponibles.`,
                                type: NotificationType.MEETING_TRANSCRIBED,
                                link: `/meeting/${meeting.id}`,
                            });
                        } else {
                            this.logger.log(`In-App notification skipped for user ${userId} per Settings preferences`);
                        }
                    } catch (error) {
                        this.logger.error(
                            `Failed to create meeting_transcribed notification for user ${userId}: ${error.message}`,
                        );
                    }
                }

                this.logger.log(
                    `✅ Created meeting_transcribed notifications for ${recipientIds.size} recipients`,
                );
            }
        }
    }

    async updateSemantic(id: string, semantic: any): Promise<void> {
        await this.recordingRepository.update(id, {
            semanticAnalysis: JSON.stringify(semantic),
        });

        console.log(`Semantic analysis saved for recording: ${id}`);
    }

    async updateSegment(segmentId: string, text: string, user: User): Promise<TranscriptSegment> {
        const segment = await this.segmentRepository.findOne({
            where: { id: segmentId }
        });

        if (!segment) throw new NotFoundException('Segment non trouvé');

        // Sécurité : vérifier l'accès via findOne qui contient la logique de droits
        await this.findOne(segment.recordingId, user);

        // 1. Mise à jour du segment
        segment.text = text;
        if (user) {
            segment.editedBy = user.name || user.email || 'Utilisateur inconnu';
        }
        await this.segmentRepository.save(segment);

        // 2. Synchronisation de la transcription globale de la Recording
        const allSegments = await this.segmentRepository.find({
            where: { recordingId: segment.recordingId },
            order: { startTime: 'ASC' }
        });

        const fullTranscription = allSegments
            .map(s => `[${s.speaker}]: ${s.text}`)
            .join('\n');

        await this.recordingRepository.update(segment.recordingId, {
            transcription: fullTranscription
        });

        return segment;
    }

    async regenerateAnalysis(id: string, user: User): Promise<void> {
        const recording = await this.findOne(id, user);
        
        if (!recording.transcription) {
            throw new BadRequestException('Aucune transcription disponible pour générer une synthèse');
        }

        // Fetch segments from database to re-vectorize
        const segments = await this.segmentRepository.find({
            where: { recordingId: id },
            order: { startTime: 'ASC' }
        });

        try {
            await this.queueAIPipeline(recording, segments);
        } catch (err) {
            throw new BadRequestException(`Erreur lors du traitement IA : ${err.message}`);
        }
    }

    async renameSpeaker(id: string, oldName: string, newName: string, user: User): Promise<void> {
        // Validation des accès
        await this.findOne(id, user);

        // 1. Mise à jour de tous les segments concernés
        await this.segmentRepository.update(
            { recordingId: id, speaker: oldName },
            { speaker: newName }
        );

        // 2. Récupération pour reconstruire les données globales
        const allSegments = await this.segmentRepository.find({
            where: { recordingId: id },
            order: { startTime: 'ASC' }
        });

        // 3. Reconstruire le bloc texte de transcription
        const fullTranscription = allSegments
            .map(s => `[${s.speaker}]: ${s.text}`)
            .join('\n');

        // 4. Mettre à jour la liste des locuteurs uniques
        const uniqueSpeakers = Array.from(new Set(allSegments.map(s => s.speaker)));

        // 5. Sauvegarder dans la table Recording
        await this.recordingRepository.update(id, {
            transcription: fullTranscription,
            speakers: JSON.stringify(uniqueSpeakers)
        });

        // 6. Récupérer le recording mis à jour et re-vectoriser/re-synthétiser
        const recording = await this.findOne(id, user);
        await this.queueAIPipeline(recording, allSegments);
    }

}
