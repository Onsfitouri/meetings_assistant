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
            relations: ['team', 'organizer', 'recording'],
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
}