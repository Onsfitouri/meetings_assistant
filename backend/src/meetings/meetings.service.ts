// src/meetings/meetings.service.ts
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Meeting, MeetingStatus } from './meeting.entity';
import { User } from '../users/user.entity'; 
import { UserRole } from '../users/role.enum';
import { MailerService } from '../mailer/mailer.service';
import { In } from 'typeorm';
import { RecordingsService } from '../recordings/recordings.service';
import { RecordingStatus } from '../recordings/recording.entity';

@Injectable()
export class MeetingsService {
    constructor(
        @InjectRepository(Meeting)
        private meetingRepository: Repository<Meeting>,

        private mailerService: MailerService,
        private recordingsService: RecordingsService,
    ) { }

    // --- Méthodes pour le Controller (API Frontend) ---

    async create(user: User, data: Partial<Meeting> & { participantIds?: string[] }): Promise<Meeting> {
        const { participantIds, ...meetingData } = data;
        
        let participants: User[] = [];
        if (participantIds && participantIds.length > 0) {
            // On récupère les utilisateurs pour les attacher à la réunion
            // On pourrait injecter UsersService, mais ici on va utiliser le manager direct ou In
            participants = await this.meetingRepository.manager.getRepository(User).find({
                where: { id: In(participantIds) }
            });
        }

        const meeting = this.meetingRepository.create({
            ...meetingData,
            organizer: user,
            team: user.team, // Par défaut, la réunion appartient à l'équipe de l'organisateur
            status: MeetingStatus.SCHEDULED,
            jitsiRoomName: `room-${Date.now()}`, 
            jitsiRoomUrl: `https://meet.local:8443/room-${Date.now()}`,
            participants: participants
        });

        const savedMeeting = await this.meetingRepository.save(meeting);

        // Envoyer les invitations par email
        if (participants.length > 0) {
            participants.forEach(participant => {
                this.mailerService.sendMeetingInvitation(participant, savedMeeting).catch(err => {
                    console.error(`Failed to send meeting invitation to ${participant.email}:`, err);
                });
            });
        }

        return savedMeeting;
    }

    async findAll(user: User): Promise<Meeting[]> {
        // Si Admin : voit tout
        if (user.role === UserRole.ADMIN) {
            return this.meetingRepository.find({ 
                relations: ['team', 'organizer', 'recording', 'participants'] 
            });
        }

        // Si Employé / Team Lead : voit les réunions de son équipe OU celles où il est participant
        return this.meetingRepository.find({
            where: [
                { team: { id: user.team?.id } },
                { participants: { id: user.id } },
                { organizer: { id: user.id } }
            ],
            relations: ['team', 'organizer', 'recording', 'participants'],
        });
    }

    async findOne(id: string, user: User): Promise<Meeting> {
        const meeting = await this.meetingRepository.findOne({
            where: { id },
            relations: ['team', 'organizer', 'recording', 'recording.segments', 'participants'],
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