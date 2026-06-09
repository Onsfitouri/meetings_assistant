import { Injectable, NotFoundException, ForbiddenException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Note, NoteFile } from './note.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/role.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notification.entity';
import { MinioService } from '../minio/minio.service';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

/** Nom du bucket MinIO dédié aux fichiers de notes */
const NOTES_BUCKET = 'notes';

/** Durée de validité des URLs pré-signées : 24 h */
const PRESIGNED_EXPIRY = 86400;

@Injectable()
export class NotesService {
  private readonly logger = new Logger(NotesService.name);

  constructor(
    @InjectRepository(Note)
    private readonly noteRepository: Repository<Note>,
    @InjectRepository(Meeting)
    private readonly meetingRepository: Repository<Meeting>,
    private readonly notificationsService: NotificationsService,
    private readonly minioService: MinioService,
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
      throw new ForbiddenException('Vous n\'avez pas accès à cette réunion');
    }

    return this.noteRepository.find({
      where: { meeting: { id: meeting.id } },
      relations: ['user'],
      order: { updatedAt: 'DESC' },
    });
  }

  /**
   * Upload un fichier vers MinIO et retourne les métadonnées NoteFile.
   */
  private async saveFile(file: Express.Multer.File): Promise<NoteFile> {
    const fileId = uuidv4();
    const ext = path.extname(file.originalname);
    const objectName = `${fileId}${ext}`;

    try {
      await this.minioService.uploadFile(objectName, file.buffer, file.mimetype, NOTES_BUCKET);

      return {
        id: fileId,
        filename: objectName,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        uploadedAt: new Date(),
        minioUrl: objectName, // Stocke le nom d'objet MinIO (pas un chemin local)
      };
    } catch (error) {
      this.logger.error(`Failed to upload file to MinIO: ${error.message}`);
      throw error;
    }
  }

  async createNote(
    meetingId: string,
    content: string,
    user: User,
    files: Express.Multer.File[] = [],
  ): Promise<Note> {
    const trimmedContent = content?.trim();
    if (!trimmedContent && (!files || files.length === 0)) {
      throw new BadRequestException('Le contenu de la note ou au moins un fichier est requis');
    }

    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
      relations: ['team', 'organizer', 'participants'],
    });

    if (!meeting) {
      throw new NotFoundException('Réunion non trouvée');
    }

    if (!this.userCanAccessMeeting(meeting, user)) {
      throw new ForbiddenException('Vous n\'avez pas accès à cette réunion');
    }

    const savedFiles: NoteFile[] = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const savedFile = await this.saveFile(file);
        savedFiles.push(savedFile);
      }
    }

    const note = this.noteRepository.create({
      content: trimmedContent || '',
      files: savedFiles,
      meeting,
      user,
    });

    const savedNote = await this.noteRepository.save(note);

    const recipientIds = new Set<string>();
    if (meeting.organizer && meeting.organizer.id !== user.id) {
      recipientIds.add(meeting.organizer.id);
    }
    if (meeting.participants && meeting.participants.length > 0) {
      meeting.participants.forEach((p) => {
        if (p.id !== user.id) {
          recipientIds.add(p.id);
        }
      });
    }

    for (const userId of recipientIds) {
      try {
        await this.notificationsService.create(userId, {
          title: `Nouvelle note partagée : ${meeting.title}`,
          message: `${user.name || 'Un membre de votre équipe'} a ajouté une note à la réunion "${meeting.title}".`,
          type: NotificationType.NOTE_SHARED,
          link: `/meeting/${meeting.id}`,
        });
      } catch (error) {
        this.logger.error(`Failed to create note_shared notification for user ${userId}: ${error.message}`);
      }
    }

    return savedNote;
  }

  async updateNote(
    id: string,
    content: string,
    user: User,
    files: Express.Multer.File[] = [],
  ): Promise<Note> {
    const trimmedContent = content?.trim();

    const note = await this.noteRepository.findOne({
      where: { id },
      relations: ['user', 'meeting'],
    });

    if (!note) {
      throw new NotFoundException('Note introuvable');
    }

    if (note.user.id !== user.id && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Vous n\'êtes pas autorisé à modifier cette note');
    }

    const newFiles: NoteFile[] = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const savedFile = await this.saveFile(file);
        newFiles.push(savedFile);
      }
    }

    const existingFiles = note.files || [];
    const updatedFiles = [...existingFiles, ...newFiles];

    if (!trimmedContent && updatedFiles.length === 0) {
      throw new BadRequestException('Le contenu de la note ou au moins un fichier est requis');
    }

    note.content = trimmedContent || '';
    note.files = updatedFiles;

    return this.noteRepository.save(note);
  }

  async deleteNote(id: string, user: User, fileId?: string): Promise<Note | void> {
    const note = await this.noteRepository.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!note) {
      throw new NotFoundException('Note introuvable');
    }

    if (note.user.id !== user.id && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Vous n\'êtes pas autorisé à supprimer cette note');
    }

    if (fileId) {
      // Suppression d'un seul fichier
      const files = note.files || [];
      const fileToDelete = files.find((f) => f.id === fileId);

      if (!fileToDelete) {
        throw new NotFoundException('Fichier introuvable dans cette note');
      }

      try {
        await this.minioService.deleteFile(fileToDelete.filename, NOTES_BUCKET);
      } catch (error) {
        this.logger.error(`Failed to delete file ${fileToDelete.filename} from MinIO: ${error.message}`);
      }

      note.files = files.filter((f) => f.id !== fileId);
      return this.noteRepository.save(note);
    } else {
      // Suppression de la note entière : supprimer tous les fichiers
      const files = note.files || [];
      for (const file of files) {
        try {
          await this.minioService.deleteFile(file.filename, NOTES_BUCKET);
        } catch (error) {
          this.logger.error(`Failed to delete file ${file.filename} from MinIO on note deletion: ${error.message}`);
        }
      }

      await this.noteRepository.delete(id);
    }
  }

  /**
   * Génère une URL pré-signée pour télécharger un fichier de note.
   */
  async getFilePresignedUrl(objectName: string): Promise<string> {
    return this.minioService.getPresignedUrl(objectName, NOTES_BUCKET, PRESIGNED_EXPIRY);
  }

  private userCanAccessMeeting(meeting: Meeting, user: User): boolean {
    const isAdmin = user.role === UserRole.ADMIN;
    const isOrganizer = meeting.organizer?.id === user.id;
    const isTeamMember = meeting.team?.id && user.team?.id && meeting.team.id === user.team.id;
    const isParticipant = meeting.participants?.some(participant => participant.id === user.id);

    return isAdmin || isOrganizer || isTeamMember || isParticipant;
  }
}
