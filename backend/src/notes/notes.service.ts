import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Note } from './note.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/role.enum';

@Injectable()
export class NotesService {
  constructor(
    @InjectRepository(Note)
    private readonly noteRepository: Repository<Note>,
    @InjectRepository(Meeting)
    private readonly meetingRepository: Repository<Meeting>,
  ) {}

  async getNotesForUser(user: User): Promise<Note[]> {
    const query = this.noteRepository.createQueryBuilder('note')
      .leftJoinAndSelect('note.meeting', 'meeting')
      .leftJoinAndSelect('note.user', 'user')
      .orderBy('note.updatedAt', 'DESC');

    if (user.role !== UserRole.ADMIN) {
      query.where('user.id = :userId', { userId: user.id });
    }

    return query.getMany();
  }

  async getMeetingNotes(meetingId: string, user: User): Promise<Note[]> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
      relations: ['team', 'organizer', 'participants'],
    });

    if (!meeting) {
      throw new NotFoundException('Réunion non trouvée');
    }

    if (!this.userCanAccessMeeting(meeting, user)) {
      throw new ForbiddenException('Vous n’avez pas accès à cette réunion');
    }

    return this.noteRepository.find({
      where: { meeting: { id: meeting.id } },
      relations: ['user'],
      order: { updatedAt: 'DESC' },
    });
  }

  async createNote(meetingId: string, content: string, user: User): Promise<Note> {
    const trimmedContent = content?.trim();
    if (!trimmedContent) {
      throw new BadRequestException('Le contenu de la note est requis');
    }

    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
      relations: ['team', 'organizer', 'participants'],
    });

    if (!meeting) {
      throw new NotFoundException('Réunion non trouvée');
    }

    if (!this.userCanAccessMeeting(meeting, user)) {
      throw new ForbiddenException('Vous n’avez pas accès à cette réunion');
    }

    const note = this.noteRepository.create({
      content: trimmedContent,
      meeting,
      user,
    });

    return this.noteRepository.save(note);
  }

  async updateNote(id: string, content: string, user: User): Promise<Note> {
    const trimmedContent = content?.trim();
    if (!trimmedContent) {
      throw new BadRequestException('Le contenu de la note est requis');
    }

    const note = await this.noteRepository.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!note) {
      throw new NotFoundException('Note introuvable');
    }

    if (note.user.id !== user.id && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Vous n’êtes pas autorisé à modifier cette note');
    }

    note.content = trimmedContent;
    return this.noteRepository.save(note);
  }

  async deleteNote(id: string, user: User): Promise<void> {
    const note = await this.noteRepository.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!note) {
      throw new NotFoundException('Note introuvable');
    }

    if (note.user.id !== user.id && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Vous n’êtes pas autorisé à supprimer cette note');
    }

    await this.noteRepository.delete(id);
  }

  private userCanAccessMeeting(meeting: Meeting, user: User): boolean {
    const isAdmin = user.role === UserRole.ADMIN;
    const isOrganizer = meeting.organizer?.id === user.id;
    const isTeamMember = meeting.team?.id && user.team?.id && meeting.team.id === user.team.id;
    const isParticipant = meeting.participants?.some(participant => participant.id === user.id);

    return isAdmin || isOrganizer || isTeamMember || isParticipant;
  }
}
