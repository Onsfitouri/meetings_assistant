// src/meetings/meetings.service.ts
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, MoreThanOrEqual, Between } from 'typeorm';
import { Meeting, MeetingStatus, PlatformType } from './meeting.entity';
import { User } from '../users/user.entity'; 
import { UserRole } from '../users/role.enum';
import { Tag } from '../tags/tag.entity';
import { MailerService } from '../mailer/mailer.service';
import { RecordingsService } from '../recordings/recordings.service';
import { RecordingStatus } from '../recordings/recording.entity';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notification.entity';

@Injectable()
export class MeetingsService {
    constructor(
        @InjectRepository(Meeting)
        private meetingRepository: Repository<Meeting>,

        private mailerService: MailerService,
        private recordingsService: RecordingsService,
        private usersService: UsersService,
        private notificationsService: NotificationsService,
    ) { }

    // --- Méthodes pour le Controller (API Frontend) ---

    async create(user: User, data: Partial<Meeting> & { participantIds?: string[], tagIds?: string[] }): Promise<Meeting> {
        const { participantIds, tagIds, ...meetingData } = data;
        
        let participants: User[] = [];
        if (participantIds && participantIds.length > 0) {
            participants = await this.meetingRepository.manager.getRepository(User).find({
                where: { id: In(participantIds) }
            });
        }

        let tags: Tag[] = [];
        if (tagIds && tagIds.length > 0) {
            tags = await this.meetingRepository.manager.getRepository(Tag).find({
                where: { id: In(tagIds) }
            });
        }

        const meeting = this.meetingRepository.create({
            status: data.status || MeetingStatus.SCHEDULED,
            jitsiRoomName: `room-${Date.now()}`, 
            jitsiRoomUrl: `https://meet.local:8443/room-${Date.now()}`,
            ...meetingData,
            organizer: user,
            team: user.team,
            participants: participants,
            tags: tags
        });

        const savedMeeting = await this.meetingRepository.save(meeting);

        // Envoyer les invitations par email et créer les notifications
        if (participants.length > 0) {
            participants.forEach(participant => {
                // Email d'invitation
                this.mailerService.sendMeetingInvitation(participant, savedMeeting).catch(err => {
                    console.error(`Failed to send meeting invitation to ${participant.email}:`, err);
                });

                // Créer une notification meeting_scheduled
                this.notificationsService.create(participant.id, {
                    title: `Nouvelle réunion programmée : ${savedMeeting.title}`,
                    message: `Vous avez été invité à rejoindre la réunion "${savedMeeting.title}" organisée par ${savedMeeting.organizer?.name || 'un membre de votre équipe'}.`,
                    type: NotificationType.MEETING_SCHEDULED,
                    link: `/meeting/${savedMeeting.id}`,
                }).catch(err => {
                    console.error(`Failed to create notification for ${participant.id}:`, err);
                });
            });
        }

        return savedMeeting;
    }

    async update(id: string, user: User, data: Partial<Meeting> & { participantIds?: string[], tagIds?: string[] }): Promise<Meeting> {
        const meeting = await this.findOne(id, user);

        if (user.role !== UserRole.ADMIN && meeting.organizer?.id !== user.id) {
            throw new ForbiddenException("Vous n'avez pas les droits pour modifier cette réunion");
        }

        const { participantIds, tagIds, ...meetingData } = data;

        if (participantIds) {
            const participants = await this.meetingRepository.manager.getRepository(User).find({
                where: { id: In(participantIds) }
            });
            meeting.participants = participants;
        }

        if (tagIds) {
            const tags = await this.meetingRepository.manager.getRepository(Tag).find({
                where: { id: In(tagIds) }
            });
            meeting.tags = tags;
        }

        Object.assign(meeting, meetingData);
        return this.meetingRepository.save(meeting);
    }

    async syncWithOutlook(user: User): Promise<void> {
        const token = await this.usersService.getValidOutlookToken(user);
        if (!token) return;

        try {
            const response = await fetch('https://graph.microsoft.com/v1.0/me/calendar/events?$top=50&$select=id,subject,bodyPreview,start,end,location,attendees,onlineMeeting', {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Prefer': 'outlook.timezone="UTC"'
                }
            });

            if (!response.ok) {
                const errText = await response.text();
                console.error('Graph API error response:', errText);
                return;
            }

            const data: any = await response.json();
            const events = data.value || [];

            for (const event of events) {
                let meeting = await this.meetingRepository.findOne({
                    where: { outlookEventId: event.id }
                });

                const startTime = new Date(event.start.dateTime);
                const endTime = new Date(event.end.dateTime);
                const title = event.subject || 'Réunion Teams/Outlook';
                const description = event.bodyPreview || '';
                const platform = event.onlineMeeting?.joinUrl ? PlatformType.TEAMS : PlatformType.OTHER;
                const jitsiRoomUrl = event.onlineMeeting?.joinUrl || event.location?.displayName || '';

                // Extraire l'ID de la réunion Teams depuis le joinUrl
                // Format : https://teams.microsoft.com/l/meetup-join/...%2F{meetingId}%40thread...
                let teamsOnlineMeetingId: string | null = null;
                if (event.onlineMeeting?.joinUrl) {
                    // L'ID online meeting est dans la propriété onlineMeeting si disponible
                    // Sinon on le récupère plus tard via l'API /me/onlineMeetings
                    teamsOnlineMeetingId = event.onlineMeeting?.joinWebUrl ? null : null;
                }

                let participants: User[] = [];
                if (event.attendees && event.attendees.length > 0) {
                    const emails = event.attendees.map((a: any) => a.emailAddress?.address).filter(Boolean);
                    if (emails.length > 0) {
                        participants = await this.meetingRepository.manager.getRepository(User).find({
                            where: { email: In(emails) }
                        });
                    }
                }

                if (!meeting) {
                    meeting = this.meetingRepository.create({
                        title,
                        description,
                        startTime,
                        endTime,
                        status: MeetingStatus.SCHEDULED,
                        platform,
                        outlookEventId: event.id,
                        jitsiRoomName: `teams-${event.id.substring(0, 12)}`,
                        jitsiRoomUrl,
                        organizer: user,
                        team: user.team,
                        participants,
                        teamsTranscriptFetched: false,
                    });
                } else {
                    meeting.title = title;
                    meeting.description = description;
                    meeting.startTime = startTime;
                    meeting.endTime = endTime;
                    meeting.platform = platform;
                    meeting.jitsiRoomUrl = jitsiRoomUrl;
                    meeting.participants = participants;
                }

                await this.meetingRepository.save(meeting);
            }
        } catch (e) {
            console.error('Erreur lors de la synchronisation Outlook:', e);
        }
    }

    /**
     * Récupère la transcription d'une réunion Teams via Microsoft Graph
     * et l'injecte dans le pipeline IA (transcription -> résumé -> sémantique)
     */
    async fetchTeamsTranscript(meetingId: string, user: User): Promise<{ success: boolean; message: string }> {
        const meeting = await this.findOne(meetingId, user);

        if (meeting.platform !== PlatformType.TEAMS) {
            return { success: false, message: 'Cette réunion n\'est pas une réunion Teams.' };
        }

        if (meeting.teamsTranscriptFetched && meeting.recording) {
            return { success: false, message: 'La transcription a déjà été récupérée.' };
        }

        const token = await this.usersService.getValidOutlookToken(user);
        if (!token) {
            return { success: false, message: 'Compte Microsoft non connecté ou token expiré. Veuillez vous reconnecter.' };
        }

        try {
            // Étape 1 : Trouver l'ID de la réunion Online depuis l'outlookEventId
            // On cherche dans les onlineMeetings de l'utilisateur
            let onlineMeetingId = meeting.teamsOnlineMeetingId;

            if (!onlineMeetingId && meeting.outlookEventId) {
                // Chercher via l'événement calendrier
                const eventResp = await fetch(
                    `https://graph.microsoft.com/v1.0/me/calendar/events/${meeting.outlookEventId}?$select=onlineMeeting`,
                    { headers: { 'Authorization': `Bearer ${token}` } }
                );

                if (eventResp.ok) {
                    const eventData: any = await eventResp.json();
                    const joinUrl = eventData.onlineMeeting?.joinUrl;

                    if (joinUrl) {
                        // Récupérer l'ID via l'API onlineMeetings avec le joinWebUrl
                        const omResp = await fetch(
                            `https://graph.microsoft.com/v1.0/me/onlineMeetings?$filter=joinWebUrl eq '${encodeURIComponent(joinUrl)}'`,
                            { headers: { 'Authorization': `Bearer ${token}` } }
                        );

                        if (omResp.ok) {
                            const omData: any = await omResp.json();
                            onlineMeetingId = omData.value?.[0]?.id || null;

                            if (onlineMeetingId) {
                                await this.meetingRepository.update(meetingId, { teamsOnlineMeetingId: onlineMeetingId });
                            }
                        }
                    }
                }
            }

            if (!onlineMeetingId) {
                return {
                    success: false,
                    message: 'Impossible de trouver l\'ID de la réunion Teams. Assurez-vous que la réunion a été enregistrée sur Teams.'
                };
            }

            // Étape 2 : Lister les transcriptions disponibles
            const transcriptsResp = await fetch(
                `https://graph.microsoft.com/v1.0/me/onlineMeetings/${onlineMeetingId}/transcripts`,
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            if (!transcriptsResp.ok) {
                const errText = await transcriptsResp.text();
                console.error('Graph Transcripts API error:', errText);
                return {
                    success: false,
                    message: 'Aucune transcription disponible. Vérifiez que l\'enregistrement est activé dans Teams et que la réunion est terminée.'
                };
            }

            const transcriptsData: any = await transcriptsResp.json();
            const transcripts = transcriptsData.value || [];

            if (transcripts.length === 0) {
                return {
                    success: false,
                    message: 'Aucune transcription trouvée pour cette réunion. La transcription automatique doit être activée dans Teams.'
                };
            }

            // Prendre la première transcription disponible
            const transcriptId = transcripts[0].id;

            // Étape 3 : Télécharger le contenu de la transcription (format VTT)
            const contentResp = await fetch(
                `https://graph.microsoft.com/v1.0/me/onlineMeetings/${onlineMeetingId}/transcripts/${transcriptId}/content?$format=text/vtt`,
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            if (!contentResp.ok) {
                return { success: false, message: 'Impossible de télécharger le contenu de la transcription.' };
            }

            const vttContent = await contentResp.text();

            // Étape 4 : Parser le VTT en segments diarisés
            const segments = this.parseVttToSegments(vttContent);

            if (segments.length === 0) {
                return { success: false, message: 'La transcription est vide ou au format non supporté.' };
            }

            // Étape 5 : Construire la transcription texte globale
            const fullTranscription = segments
                .map(s => `[${s.speaker}]: ${s.text}`)
                .join('\n');

            // Étape 6 : Créer un enregistrement fictif et déclencher le pipeline IA
            const minioUrl = `teams-transcript://${onlineMeetingId}/${transcriptId}`;
            const recording = await this.recordingsService.createFromWebhook(
                meeting.jitsiRoomName || `teams-${meetingId}`,
                minioUrl,
                `teams-transcript-${meetingId}.vtt`,
                meetingId
            );

            // Étape 7 : Mettre à jour directement la transcription et déclencher l'IA
            await this.recordingsService.updateTranscription(
                recording.id,
                fullTranscription,
                [...new Set(segments.map(s => s.speaker))], // locuteurs uniques
                segments.map(s => ({ // format diarization
                    speaker: s.speaker,
                    start: s.start,
                    end: s.end,
                    text: s.text,
                }))
            );

            // Marquer la transcription comme récupérée
            await this.meetingRepository.update(meetingId, {
                teamsTranscriptFetched: true,
                status: MeetingStatus.IN_PROGRESS,
            });

            return {
                success: true,
                message: `Transcription récupérée avec succès (${segments.length} segments). L'analyse IA a démarré.`
            };

        } catch (e) {
            console.error('Erreur fetchTeamsTranscript:', e);
            return { success: false, message: `Erreur inattendue : ${e.message}` };
        }
    }

    /**
     * Parse un fichier VTT (WebVTT) Teams en segments [{speaker, start, end, text}]
     * Format Teams VTT :
     * 00:00:01.000 --> 00:00:05.000
     * <v John Doe>Hello world
     */
    private parseVttToSegments(vttContent: string): { speaker: string; start: number; end: number; text: string }[] {
        const segments: { speaker: string; start: number; end: number; text: string }[] = [];
        const lines = vttContent.split('\n');

        const timeToSeconds = (t: string): number => {
            const parts = t.split(':');
            if (parts.length === 3) {
                const [h, m, s] = parts;
                return parseFloat(h) * 3600 + parseFloat(m) * 60 + parseFloat(s);
            } else if (parts.length === 2) {
                const [m, s] = parts;
                return parseFloat(m) * 60 + parseFloat(s);
            }
            return 0;
        };

        let i = 0;
        while (i < lines.length) {
            const line = lines[i].trim();

            // Détecter une ligne de timing : "00:00:01.000 --> 00:00:05.000"
            const timingMatch = line.match(/^(\d{1,2}:\d{2}[:.\d]*)\s-->\s(\d{1,2}:\d{2}[:.\d]*)/);
            if (timingMatch) {
                const start = timeToSeconds(timingMatch[1]);
                const end = timeToSeconds(timingMatch[2]);

                // Collecter les lignes de texte suivantes
                const textLines: string[] = [];
                i++;
                while (i < lines.length && lines[i].trim() !== '') {
                    textLines.push(lines[i].trim());
                    i++;
                }

                const rawText = textLines.join(' ');

                // Extraire le locuteur depuis <v Speaker Name>Texte
                const speakerMatch = rawText.match(/^<v ([^>]+)>(.*)$/);
                if (speakerMatch) {
                    segments.push({
                        speaker: speakerMatch[1].trim(),
                        start,
                        end,
                        text: speakerMatch[2].replace(/<[^>]+>/g, '').trim(), // Enlever les balises HTML
                    });
                } else if (rawText) {
                    // Pas de locuteur identifié, on met 'Participant'
                    segments.push({
                        speaker: 'Participant',
                        start,
                        end,
                        text: rawText.replace(/<[^>]+>/g, '').trim(),
                    });
                }
            } else {
                i++;
            }
        }

        return segments;
    }

    async findAll(user: User): Promise<Meeting[]> {
        // Si Admin : voit tout
        if (user.role === UserRole.ADMIN) {
            return this.meetingRepository.find({ 
                relations: ['team', 'organizer', 'recording', 'participants', 'tags'] 
            });
        }

        // Si Employé / Team Lead : voit les réunions de son équipe OU celles où il est participant
        return this.meetingRepository.find({
            where: [
                { team: { id: user.team?.id } },
                { participants: { id: user.id } },
                { organizer: { id: user.id } }
            ],
            relations: ['team', 'organizer', 'recording', 'participants', 'tags'],
        });
    }

    async findOne(id: string, user: User): Promise<Meeting> {
        const meeting = await this.meetingRepository.findOne({
            where: { id },
            relations: ['team', 'organizer', 'recording', 'recording.segments', 'participants', 'tags'],
            order: {
                recording: {
                    segments: {
                        startTime: 'ASC'
                    }
                }
            }
        });

        if (!meeting) throw new NotFoundException('Réunion non trouvée');

        // Vérification des droits d'accès
        const isAdmin = user.role === UserRole.ADMIN;
        const isTeamMember = user.team && meeting.team && user.team.id === meeting.team.id;
        const isOrganizer = meeting.organizer && meeting.organizer.id === user.id;
        const isParticipant = meeting.participants?.some(p => p.id === user.id);

        if (!isAdmin && !isTeamMember && !isOrganizer && !isParticipant) {
            throw new ForbiddenException('Vous n\'avez pas accès à cette réunion');
        }

        return meeting;
    }

    // --- Méthodes pour le Webhook (Pipeline IA) ---

    async findBySessionId(sessionId: string): Promise<Meeting | null> {
        return this.meetingRepository.findOne({
            where: { jitsiRoomName: sessionId },
            relations: ['team']
        });
    }

    async updateStatus(id: string, status: MeetingStatus): Promise<void> {
        await this.meetingRepository.update(id, { status });
    }
      // src/meetings/meetings.service.ts

    async getMeetingStats(id: string, user: User) {
        // 1. Récupérer la réunion (vérifie aussi les droits d'accès via findOne)
        const meeting = await this.findOne(id,user);

        // 2. Vérifier si on a les données nécessaires
        if (!meeting.recording || !meeting.recording.diarization) {
        return { 
            totalDuration: 0, 
            speakers: [], 
            speakerCount: 0,
            message: "Aucune donnée de diarization disponible pour cette réunion." 
        };
        }

        // 3. Parser le JSON de diarization
        // Format attendu : [{ speaker: "SPEAKER_00", start: 0.0, end: 5.2 }, ...]
        let segments;
        try {
        segments = JSON.parse(meeting.recording.diarization);
        } catch (e) {
        throw new Error('Impossible de lire les données de diarization');
        }

        if (!Array.isArray(segments)) {
        return { totalDuration: 0, speakers: [], speakerCount: 0 };
        }

        // 4. Calculer les durées
        const speakerStats: { [key: string]: number } = {};
        let totalDuration = 0;

        segments.forEach((seg: any) => {
        const duration = seg.end - seg.start;
        const speaker = seg.speaker || 'Inconnu';
        
        if (duration > 0) {
            speakerStats[speaker] = (speakerStats[speaker] || 0) + duration;
            totalDuration += duration;
        }
        });

        // 5. Formater les résultats pour le Frontend
        const speakers = Object.keys(speakerStats).map(speaker => ({
        speaker,
        duration: Math.round(speakerStats[speaker]), // en secondes
        percentage: totalDuration > 0 ? parseFloat(((speakerStats[speaker] / totalDuration) * 100).toFixed(1)) : 0
        }));

        // Trier par celui qui parle le plus
        speakers.sort((a, b) => b.duration - a.duration);

        return {
        totalDuration: Math.round(totalDuration),
        speakers,
        speakerCount: speakers.length
        };
    }

    async saveChatHistory(id: string, chatHistory: any[], user: User): Promise<void> {
        const meeting = await this.findOne(id, user); // verifies access
        await this.meetingRepository.update(id, {
            chatHistory: JSON.stringify(chatHistory)
        });

        // Fix race condition: if the meeting already has a recording and the transcription
        // has finished, the pipeline processed an empty chat history.
        // We re-run the AI pipeline to vectorize and synthesize with the new chat messages.
        if (meeting.recording) {
            const status = meeting.recording.status;
            if (
                status === RecordingStatus.TRANSCRIBED ||
                status === RecordingStatus.SUMMARIZING ||
                status === RecordingStatus.COMPLETED
            ) {
                try {
                    await this.recordingsService.regenerateAnalysis(meeting.recording.id, user);
                } catch (err) {
                    console.error(`Failed to auto-reprocess AI pipeline after chat update: ${err.message}`);
                }
            }
        }
    }

    async getDashboardStats(user: User) {
        const now = new Date();
        const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        // 1. Filtre utilisateur pour la sécurité d'accès
        const userFilter = user.role === UserRole.ADMIN ? {} : [
            { team: { id: user.team?.id } },
            { participants: { id: user.id } },
            { organizer: { id: user.id } }
        ];

        // 2. Durée totale des enregistrements (seulement ID et duration)
        const meetingsWithRecordings = await this.meetingRepository.find({
            where: userFilter,
            relations: ['recording'],
            select: {
                id: true,
                recording: {
                    id: true,
                    duration: true,
                    status: true
                }
            }
        });

        let totalSeconds = 0;
        let completedAnalyses = 0;
        for (const m of meetingsWithRecordings) {
            if (m.recording?.duration) {
                totalSeconds += m.recording.duration;
            }
            if (m.recording?.status === RecordingStatus.COMPLETED || m.status === MeetingStatus.PROCESSED) {
                completedAnalyses++;
            }
        }

        // Formater la durée (ex: "12h 30m")
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const totalRecordingsDuration = `${hours}h ${minutes.toString().padStart(2, '0')}m`;

        // 3. Prochaine réunion programmée (startTime > maintenant)
        let nextMeeting: Meeting | null = null;
        const upcomingMeetings = await this.meetingRepository.find({
            where: user.role === UserRole.ADMIN ? {
                status: MeetingStatus.SCHEDULED,
                startTime: MoreThanOrEqual(now)
            } : [
                { team: { id: user.team?.id }, status: MeetingStatus.SCHEDULED, startTime: MoreThanOrEqual(now) },
                { participants: { id: user.id }, status: MeetingStatus.SCHEDULED, startTime: MoreThanOrEqual(now) },
                { organizer: { id: user.id }, status: MeetingStatus.SCHEDULED, startTime: MoreThanOrEqual(now) }
            ],
            order: {
                startTime: 'ASC'
            },
            take: 1
        });
        if (upcomingMeetings.length > 0) {
            nextMeeting = upcomingMeetings[0];
        }

        // 4. Nombre de réunions et tendance mensuelle
        const meetingsCountThisMonth = await this.meetingRepository.count({
            where: user.role === UserRole.ADMIN ? {
                createdAt: MoreThanOrEqual(startOfThisMonth)
            } : [
                { team: { id: user.team?.id }, createdAt: MoreThanOrEqual(startOfThisMonth) },
                { participants: { id: user.id }, createdAt: MoreThanOrEqual(startOfThisMonth) },
                { organizer: { id: user.id }, createdAt: MoreThanOrEqual(startOfThisMonth) }
            ]
        });

        const meetingsCountLastMonth = await this.meetingRepository.count({
            where: user.role === UserRole.ADMIN ? {
                createdAt: Between(startOfLastMonth, startOfThisMonth)
            } : [
                { team: { id: user.team?.id }, createdAt: Between(startOfLastMonth, startOfThisMonth) },
                { participants: { id: user.id }, createdAt: Between(startOfLastMonth, startOfThisMonth) },
                { organizer: { id: user.id }, createdAt: Between(startOfLastMonth, startOfThisMonth) }
            ]
        });

        let trendPercentage = 0;
        if (meetingsCountLastMonth > 0) {
            trendPercentage = Math.round(((meetingsCountThisMonth - meetingsCountLastMonth) / meetingsCountLastMonth) * 100);
        } else if (meetingsCountThisMonth > 0) {
            trendPercentage = 100;
        }

        const meetingsTrend = trendPercentage >= 0 ? `+${trendPercentage}% vs mois dernier` : `${trendPercentage}% vs mois dernier`;

        // 5. Actions prioritaires basées sur les tâches IA (action_items)
        const processedMeetings = await this.meetingRepository.find({
            where: user.role === UserRole.ADMIN ? {
                status: MeetingStatus.PROCESSED
            } : [
                { team: { id: user.team?.id }, status: MeetingStatus.PROCESSED },
                { participants: { id: user.id }, status: MeetingStatus.PROCESSED },
                { organizer: { id: user.id }, status: MeetingStatus.PROCESSED }
            ],
            relations: ['recording'],
            order: {
                updatedAt: 'DESC'
            },
            take: 10
        });

        const priorityActions: any[] = [];
        for (const pm of processedMeetings) {
            if (pm.recording?.summary) {
                try {
                    const summaryData = JSON.parse(pm.recording.summary);
                    const actionItems = summaryData.action_items || [];
                    
                    for (const item of actionItems) {
                        priorityActions.push({
                            id: `${pm.id}-${item.task.substring(0, 10)}-${Math.random().toString(36).substr(2, 4)}`,
                            task: item.task,
                            assignee: item.assignee || 'Non assigné',
                            deadline: item.deadline || 'Pas de date',
                            meetingId: pm.id,
                            meetingTitle: pm.title
                        });
                    }
                } catch (e) {
                    console.error(`Failed to parse summary for meeting ${pm.id}:`, e);
                }
            }
        }

        // Limiter à 5 actions prioritaires
        const finalActions = priorityActions.slice(0, 5);

        return {
            totalMeetingsThisMonth: meetingsCountThisMonth,
            meetingsTrend,
            completedAnalyses,
            totalRecordingsDuration,
            nextMeeting: nextMeeting ? {
                id: nextMeeting.id,
                title: nextMeeting.title,
                startTime: nextMeeting.startTime,
                platform: nextMeeting.platform,
                jitsiRoomUrl: nextMeeting.jitsiRoomUrl
            } : null,
            priorityActions: finalActions
        };
    }

    async remove(id: string, user: User): Promise<void> {
        // Seul l'admin peut supprimer n'importe quelle réunion (ou l'organisateur)
        // Dans le cadre du backoffice admin, on vérifie surtout le rôle admin
        const meeting = await this.meetingRepository.findOne({ where: { id } });
        
        if (!meeting) {
            throw new NotFoundException(`Réunion #${id} non trouvée`);
        }

        if (user.role !== UserRole.ADMIN && meeting.organizer?.id !== user.id) {
            throw new ForbiddenException('Vous n\'avez pas les droits pour supprimer cette réunion');
        }

        await this.meetingRepository.delete(id);
    }
}