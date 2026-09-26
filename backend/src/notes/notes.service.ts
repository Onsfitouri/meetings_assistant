import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Note, NoteFile } from './note.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/role.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notification.entity';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

interface UploadedFileLike {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class NotesService {
  private readonly logger = new Logger(NotesService.name);
  private readonly uploadsDir = path.join(process.cwd(), 'uploads', 'notes');

  constructor(
    @InjectRepository(Note)
    private readonly noteRepository: Repository<Note>,
    @InjectRepository(Meeting)
    private readonly meetingRepository: Repository<Meeting>,
    private readonly notificationsService: NotificationsService,
  ) {
    // Créer le répertoire s'il n'existe pas
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  async getNotesForUser(user: User): Promise<Note[]> {
    const query = this.noteRepository
      .createQueryBuilder('note')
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

  /**
   * Sauvegarde un fichier uploadé
   */
  private async saveFile(
    file: UploadedFileLike,
    meetingId: string,
  ): Promise<NoteFile> {
    const fileId = uuidv4();
    const ext = path.extname(file.originalname);
    const filename = `${fileId}${ext}`;
    const filePath = path.join(this.uploadsDir, filename);

    try {
      // Écrire le fichier sur le disque
      fs.writeFileSync(filePath, file.buffer);

      return {
        id: fileId,
        filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        uploadedAt: new Date(),
        minioUrl: `/files/notes/${filename}`, // URL d'accès au fichier
      };
    } catch (error) {
      this.logger.error(`Failed to save file: ${error.message}`);
      throw error;
    }
  }

  async createNote(
    meetingId: string,
    content: string,
    user: User,
    files: UploadedFileLike[] = [],
  ): Promise<Note> {
    const trimmedContent = content?.trim();
    if (!trimmedContent && (!files || files.length === 0)) {
      throw new BadRequestException(
        'Le contenu de la note ou au moins un fichier est requis',
      );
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

    const savedFiles: NoteFile[] = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const savedFile = await this.saveFile(file, meetingId);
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
        this.logger.error(
          `Failed to create note_shared notification for user ${userId}: ${error.message}`,
        );
      }
    }

    return savedNote;
  }

  async updateNote(
    id: string,
    content: string,
    user: User,
    files: UploadedFileLike[] = [],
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
      throw new ForbiddenException(
        'Vous n’êtes pas autorisé à modifier cette note',
      );
    }

    const newFiles: NoteFile[] = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const savedFile = await this.saveFile(file, note.meeting.id);
        newFiles.push(savedFile);
      }
    }

    const existingFiles = note.files || [];
    const updatedFiles = [...existingFiles, ...newFiles];

    if (!trimmedContent && updatedFiles.length === 0) {
      throw new BadRequestException(
        'Le contenu de la note ou au moins un fichier est requis',
      );
    }

    note.content = trimmedContent || '';
    note.files = updatedFiles;

    return this.noteRepository.save(note);
  }

  async deleteNote(
    id: string,
    user: User,
    fileId?: string,
  ): Promise<Note | void> {
    const note = await this.noteRepository.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!note) {
      throw new NotFoundException('Note introuvable');
    }

    if (note.user.id !== user.id && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Vous n’êtes pas autorisé à supprimer cette note',
      );
    }

    if (fileId) {
      const files = note.files || [];
      const fileToDelete = files.find((f) => f.id === fileId);

      if (!fileToDelete) {
        throw new NotFoundException('Fichier introuvable dans cette note');
      }

      const filePath = path.join(this.uploadsDir, fileToDelete.filename);
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (error) {
        this.logger.error(
          `Failed to delete physical file ${filePath}: ${error.message}`,
        );
      }

      note.files = files.filter((f) => f.id !== fileId);
      return this.noteRepository.save(note);
    } else {
      const files = note.files || [];
      for (const file of files) {
        const filePath = path.join(this.uploadsDir, file.filename);
        try {
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        } catch (error) {
          this.logger.error(
            `Failed to delete physical file ${filePath} on note deletion: ${error.message}`,
          );
        }
      }

      await this.noteRepository.delete(id);
    }
  }

  private userCanAccessMeeting(meeting: Meeting, user: User): boolean {
    const isAdmin = user.role === UserRole.ADMIN;
    const isOrganizer = meeting.organizer?.id === user.id;
    const isTeamMember =
      meeting.team?.id && user.team?.id && meeting.team.id === user.team.id;
    const isParticipant = meeting.participants?.some(
      (participant) => participant.id === user.id,
    );

    return isAdmin || isOrganizer || isTeamMember || isParticipant;
  }
}
