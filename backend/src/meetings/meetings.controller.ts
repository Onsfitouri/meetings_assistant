import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
  Delete,
  Patch,
  Query,
  Res,
  ForbiddenException,
} from '@nestjs/common';
import { Throttle, SkipThrottle } from '@nestjs/throttler';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { MeetingsService } from './meetings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/role.enum';
import { Meeting, MeetingStatus } from './meeting.entity';
import { RecordingsService } from '../recordings/recordings.service';
import { NotesService } from '../notes/notes.service';
import { Request } from 'express';
import { User } from '../users/user.entity';
import * as Minio from 'minio';
import { ConfigService } from '@nestjs/config';
import { PaginationDto } from '../common/dto/pagination.dto';

interface UploadedFileLike {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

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
  findAll(@Req() req: RequestWithUser, @Query() pagination: PaginationDto) {
    // On passe l'utilisateur connecté au service pour filtrer les données
    return this.meetingsService.findAll(req.user, pagination);
  }

  @Get('dashboard/stats')
  async getDashboardStats(@Req() req: RequestWithUser) {
    return this.meetingsService.getDashboardStats(req.user);
  }

  // ── Analytics utilisateur (front-office) ──────────────────────────────────
  @Get('analytics/me')
  async getMyAnalytics(@Req() req: RequestWithUser) {
    return this.meetingsService.getUserAnalytics(req.user);
  }

  // ── Analytics globaux (admin + HR) ou équipe (team_lead) ────────────────
  @Get('admin/analytics')
  @UseGuards(RolesGuard)
  @Roles(UserRole.HR, UserRole.TEAM_LEAD, UserRole.ADMIN)
  async getAdminAnalytics(
    @Req() req: RequestWithUser,
    @Query('teamId') teamId?: string,
    @Query('platform') platform?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    // TEAM_LEAD : filtrer automatiquement sur son équipe si aucun filtre fourni
    const resolvedTeamId =
      req.user.role === UserRole.TEAM_LEAD
        ? (teamId ?? req.user.team?.id)
        : teamId;
    return this.meetingsService.getAdminAnalytics({
      teamId: resolvedTeamId,
      platform,
      from,
      to,
    });
  }

  // ── Export CSV global : admin et RH uniquement ───────────────────────────
  @Get('admin/export-csv')
  @UseGuards(RolesGuard)
  @Roles(UserRole.HR, UserRole.ADMIN)
  async exportAdminCsv(
    @Req() req: RequestWithUser,
    @Res() res: Response,
    @Query('teamId') teamId?: string,
    @Query('platform') platform?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const csv = await this.meetingsService.generateAdminCsv({
      teamId,
      platform,
      from,
      to,
    });
    const filename = `reunions-${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv); // BOM UTF-8 pour Excel
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.meetingsService.findOne(id, req.user);
  }

  @Post()
  async create(@Req() req: RequestWithUser, @Body() body: Partial<Meeting>) {
    const meeting = await this.meetingsService.create(req.user, body);
    this.meetingsService.afterCreate(meeting, req.user);
    return meeting;
  }
  @Post('upload')
  @Throttle({
    short: { limit: 3, ttl: 60000 },
    medium: { limit: 10, ttl: 60000 },
  }) // 10 uploads / min max
  @UseInterceptors(FileInterceptor('file')) // 'file' est le nom du champ dans le formulaire
  async uploadMeeting(
    @UploadedFile() file: UploadedFileLike,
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
        file.buffer, // Le fichier en mémoire (grâce à FileInterceptor par défaut)
        file.size,
        { 'Content-Type': file.mimetype },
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
      meeting.id, // On force le lien avec l'ID de la réunion créée
    );

    return meeting;
  }

  @Post(':id/upload')
  @Throttle({
    short: { limit: 3, ttl: 60000 },
    medium: { limit: 10, ttl: 60000 },
  }) // 10 uploads / min max
  @UseInterceptors(FileInterceptor('file'))
  async uploadRecordingForExistingMeeting(
    @Param('id') id: string,
    @UploadedFile() file: UploadedFileLike,
    @Req() req: RequestWithUser,
  ) {
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    const meeting = await this.meetingsService.findOne(id, req.user);
    if (!meeting) {
      throw new NotFoundException('Réunion non trouvée');
    }

    await this.meetingsService.updateStatus(id, MeetingStatus.IN_PROGRESS);

    const extension = file.originalname.split('.').pop();
    const objectName = `${meeting.id}.${extension}`;

    try {
      await this.minioClient.putObject(
        'recordings',
        objectName,
        file.buffer,
        file.size,
        { 'Content-Type': file.mimetype },
      );
    } catch (error) {
      console.error('MinIO Upload Error', error);
    }

    const minioUrl = `http://${this.configService.get('MINIO_ENDPOINT')}:${this.configService.get('MINIO_PORT')}/recordings/${objectName}`;

    await this.recordingsService.createFromWebhook(
      meeting.id,
      minioUrl,
      objectName,
      meeting.id,
    );

    return this.meetingsService.findOne(id, req.user);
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
  async saveChat(
    @Param('id') id: string,
    @Body('chatHistory') chatHistory: any[],
    @Req() req: RequestWithUser,
  ) {
    return this.meetingsService.saveChatHistory(id, chatHistory, req.user);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
    @Body() body: any,
  ) {
    return this.meetingsService.update(id, req.user, body);
  }

  @Post('sync/outlook')
  async syncOutlook(@Req() req: RequestWithUser) {
    await this.meetingsService.syncWithOutlook(req.user);
    return { success: true };
  }

  /**
   * Récupère la transcription d'une réunion Teams depuis Microsoft Graph
   * et injecte dans le pipeline IA
   */
  @Post(':id/fetch-teams-transcript')
  async fetchTeamsTranscript(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
  ) {
    return this.meetingsService.fetchTeamsTranscript(id, req.user);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.meetingsService.remove(id, req.user);
  }
}
