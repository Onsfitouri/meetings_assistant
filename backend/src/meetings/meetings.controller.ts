import { Controller, Get, Post, Body, Param, UseGuards, Req, UseInterceptors, UploadedFile, BadRequestException, Delete ,Patch} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MeetingsService } from './meetings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Meeting, MeetingStatus } from './meeting.entity';
import { RecordingsService } from '../recordings/recordings.service';
import { NotesService } from '../notes/notes.service';
import { Request } from 'express';
import { User } from '../users/user.entity';
import * as Minio from 'minio';
import { ConfigService } from '@nestjs/config';

// Interface pour typer la requête
interface RequestWithUser extends Request {
  user: User;
}

@Controller('meetings')
@UseGuards(JwtAuthGuard) // Protéger toutes les routes de ce contrôleur
export class MeetingsController {
  private minioClient: Minio.Client;
  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly recordingsService: RecordingsService,
    private readonly notesService: NotesService,
    private configService: ConfigService,
  ) {
      this.minioClient = new Minio.Client({
      endPoint: this.configService.get('MINIO_ENDPOINT', 'localhost'),
      port: parseInt(this.configService.get('MINIO_PORT', '9000')),
      useSSL: false,
      accessKey: this.configService.get('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: this.configService.get('MINIO_SECRET_KEY', 'minioadmin123'),
    });
    }

  @Get()
  findAll(@Req() req: RequestWithUser) {
    // On passe l'utilisateur connecté au service pour filtrer les données
    return this.meetingsService.findAll(req.user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.meetingsService.findOne(id, req.user);
  }

  @Post()
  create(@Req() req: RequestWithUser, @Body() body: Partial<Meeting>) {
    return this.meetingsService.create(req.user, body);
  }
    @Post('upload')
  @UseInterceptors(FileInterceptor('file')) // 'file' est le nom du champ dans le formulaire
  async uploadMeeting(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any, // Contient le titre
    @Req() req: RequestWithUser,
  ) {
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    // 1. Créer la Meeting en base
    const meeting = await this.meetingsService.create(req.user, {
      title: body.title || 'Réunion Importée',
      status: MeetingStatus.IN_PROGRESS,
      participantIds: body.participantIds || [], // FormData might send this
    });

    // 2. Préparer le nom du fichier pour MinIO
    // On utilise l'ID de la meeting comme nom de base pour faciliter le lien (ou un UUID)
    const extension = file.originalname.split('.').pop();
    const objectName = `${meeting.id}.${extension}`; 

    // 3. Uploader le fichier vers MinIO
    try {
      await this.minioClient.putObject(
        'recordings', // Nom du bucket
        objectName,
        file.buffer,   // Le fichier en mémoire (grâce à FileInterceptor par défaut)
        file.size,
        { 'Content-Type': file.mimetype }
      );
    } catch (error) {
      console.error('MinIO Upload Error', error);
      // On continue quand même pour logger l'erreur, mais on pourrait annuler la réunion
    }

    // 4. Créer l'entité Recording et déclencher l'IA
    const minioUrl = `http://${this.configService.get('MINIO_ENDPOINT')}:${this.configService.get('MINIO_PORT')}/recordings/${objectName}`;
    
    // On appelle directement le service qui simule le webhook
    await this.recordingsService.createFromWebhook(
      meeting.id, // sessionId (sans l'extension, pour correspondre au Webhook Minio)
      minioUrl,
      objectName, // objectKey
      meeting.id  // On force le lien avec l'ID de la réunion créée
    );

    return meeting;
  }

    @Get(':id/stats')
    async getStats(@Param('id') id: string, @Req() req: RequestWithUser) {
      return this.meetingsService.getMeetingStats(id, req.user);
    }

    @Get(':id/notes')
    async getMeetingNotes(@Param('id') id: string, @Req() req: RequestWithUser) {
      return this.notesService.getMeetingNotes(id, req.user);
    }

    @Post(':id/notes')
    async createMeetingNote(
      @Param('id') id: string,
      @Body('content') content: string,
      @Req() req: RequestWithUser,
    ) {
      return this.notesService.createNote(id, content, req.user);
    }

    @Patch(':id/chat')
    async saveChat(@Param('id') id: string, @Body('chatHistory') chatHistory: any[], @Req() req: RequestWithUser) {
      return this.meetingsService.saveChatHistory(id, chatHistory, req.user);
    }

    @Delete(':id')
    async remove(@Param('id') id: string, @Req() req: RequestWithUser) {
      return this.meetingsService.remove(id, req.user);
    }
}