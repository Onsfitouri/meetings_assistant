// src/meetings/meetings.service.ts
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Meeting, MeetingStatus } from './meeting.entity';
import { User } from '../users/user.entity'; 
import { UserRole } from '../users/role.enum';

@Injectable()
export class MeetingsService {
    constructor(
        @InjectRepository(Meeting)
        private meetingRepository: Repository<Meeting>,
    ) { }

    // --- Méthodes pour le Controller (API Frontend) ---

    async create(user: User, data: Partial<Meeting>): Promise<Meeting> {
        const meeting = this.meetingRepository.create({
            ...data,
            organizer: user,
            team: user.team, // Par défaut, la réunion appartient à l'équipe de l'organisateur
            status: MeetingStatus.SCHEDULED,
            // Génération simple d'un nom de salle unique
            jitsiRoomName: `room-${Date.now()}`, 
            jitsiRoomUrl: `https://meet.local:8443/room-${Date.now()}`,
        });
        return this.meetingRepository.save(meeting);
    }

    async findAll(user: User): Promise<Meeting[]> {
        // Si Admin : voit tout
        if (user.role === UserRole.ADMIN) {
            return this.meetingRepository.find({ 
                relations: ['team', 'organizer', 'recording'] 
            });
        }

        // Si Employé / Team Lead : voit uniquement les réunions de son équipe
        if (user.team) {
            return this.meetingRepository.find({
                where: { team: { id: user.team.id } },
                relations: ['team', 'organizer', 'recording'],
            });
        }

        // Si pas d'équipe et pas admin (ex: RH non assigné) : rien
        return [];
    }

    async findOne(id: string, user: User): Promise<Meeting> {
        const meeting = await this.meetingRepository.findOne({
            where: { id },
            relations: ['team', 'organizer', 'recording', 'recording.segments'],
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

        if (!isAdmin && !isTeamMember && !isOrganizer) {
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