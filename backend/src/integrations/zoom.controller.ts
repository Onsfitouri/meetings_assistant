import { Controller, Post, Headers, UnauthorizedException, BadRequestException, UseInterceptors, UploadedFile, Body, UseGuards, Req } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MeetingsService } from '../meetings/meetings.service';
import { RecordingsService } from '../recordings/recordings.service';
import { UsersService } from '../users/users.service';
import { Meeting, MeetingStatus, PlatformType } from '../meetings/meeting.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ZoomService } from './zoom.service';
import { ZoomCalendarService } from './zoom-calendar.service';
import * as Minio from 'minio';
import * as crypto from 'crypto';

@Controller('integrations/zoom')
export class ZoomController {
  private minioClient: Minio.Client;

  constructor(
    private configService: ConfigService,
    private meetingsService: MeetingsService,
    private recordingsService: RecordingsService,
    private usersService: UsersService,
    private zoomService: ZoomService,
    private zoomCalendarService: ZoomCalendarService,
    @InjectRepository(Meeting)
    private meetingRepository: Repository<Meeting>,
  ) {
    this.minioClient = new Minio.Client({
      endPoint: this.configService.get('MINIO_ENDPOINT', 'localhost'),
      port: parseInt(this.configService.get('MINIO_PORT', '9000')),
      useSSL: false,
      accessKey: this.configService.get('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: this.configService.get('MINIO_SECRET_KEY', 'minioadmin123'),
    });
  }

  // ---- Solution A: Création de Réunion Zoom API ----
  
  @UseGuards(JwtAuthGuard)
  @Post('create')
  async createZoomMeeting(@Req() req: any, @Body() body: any) {
    const { title, participantIds, description, startTime, duration } = body;

    if (!title) {
      throw new BadRequestException('Le titre est requis');
    }

    try {
      // 1. Appel API Zoom S2S pour créer le lien
      const zoomMeeting = await this.zoomService.createMeeting(
        title, 
        startTime ? new Date(startTime) : undefined, 
        duration || 60
      );

      // 2. Création de la réunion dans notre BDD
      // On réutilise jitsiRoomUrl pour stocker le lien Zoom par simplicité
      const meeting = await this.meetingsService.create(req.user, {
        title,
        description,
        status: startTime ? MeetingStatus.SCHEDULED : MeetingStatus.IN_PROGRESS,
        platform: PlatformType.ZOOM,
        jitsiRoomUrl: zoomMeeting.join_url,
        jitsiRoomName: zoomMeeting.id.toString(), // ID Zoom
        participantIds,
      });

      return {
        success: true,
        meeting,
        zoomData: zoomMeeting
      };
    } catch (e: any) {
      const detail = e?.message || 'Erreur inconnue';
      console.error('Erreur Création Réunion Zoom:', detail);
      throw new BadRequestException(`Échec Zoom API — ${detail}`);
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('sync')
  async syncZoomCalendar(@Req() req: any) {
    try {
      const result = await this.zoomCalendarService.syncMeetings(req.user);
      return {
        success: true,
        ...result
      };
    } catch (e: any) {
      console.error('Erreur Sync Zoom Calendar:', e.message);
      throw new BadRequestException(`Échec de la synchronisation du calendrier Zoom — ${e.message}`);
    }
  }

  // ---- Webhook de Zoom ----

  @Post('webhook')
  async handleZoomWebhook(@Body() body: any, @Headers('x-zm-signature') signature: string, @Headers('x-zm-request-timestamp') timestamp: string) {
    const webhookSecret = this.configService.get('ZOOM_WEBHOOK_SECRET');
    if (!webhookSecret) {
      console.warn("ZOOM_WEBHOOK_SECRET non configuré");
      return { success: false };
    }

    // 1. Validation de l'Endpoint (Zoom URL Validation Event)
    if (body.event === 'endpoint.url_validation') {
      const plainToken = body.payload.plainToken;
      const hashForValidate = crypto.createHmac('sha256', webhookSecret).update(plainToken).digest('hex');
      return {
        plainToken: plainToken,
        encryptedToken: hashForValidate
      };
    }

    // 2. Sécurité : vérifier la signature du Webhook
    const message = `v0:${timestamp}:${JSON.stringify(body)}`;
    const hash = crypto.createHmac('sha256', webhookSecret).update(message).digest('hex');
    const signatureGenerated = `v0=${hash}`;
    if (signature !== signatureGenerated) {
      throw new UnauthorizedException('Signature Webhook Invalide');
    }

    // 3. Traitement des événements Zoom
    console.log(`[Zoom Webhook] Reçu: ${body.event}`);

    if (body.event === 'meeting.ended') {
      const zoomMeetingId = body.payload.object.id;
      console.log(`✅ La réunion Zoom ${zoomMeetingId} est terminée. Nous pouvons maintenant attendre le fichier du watcher local !`);
      
      // Ici, nous pourrions par exemple chercher la réunion dans notre BDD 
      // et lui envoyer une notification ou changer son statut.
    }

    return { success: true };
  }

  // ---- Solution B: Le Local Watcher ----

  @Post('watcher-upload')
  @UseInterceptors(FileInterceptor('file'))
  async handleWatcherUpload(
    @Headers('x-zoom-secret') secret: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
  ) {
    const expectedSecret = this.configService.get('ZOOM_WATCHER_SECRET');
    if (!expectedSecret || secret !== expectedSecret) {
      throw new UnauthorizedException('Clé secrète invalide ou non configurée.');
    }

    if (!file) {
      throw new BadRequestException('Aucun fichier audio fourni.');
    }

    const allUsers = await this.usersService.findAll();
    if (allUsers.length === 0) {
      throw new BadRequestException('Aucun utilisateur dans la base pour créer la réunion.');
    }
    const defaultUser = allUsers[0];

    const title = body.title || 'Nouvelle Réunion Zoom (Auto)';

    // Chercher une réunion Zoom en cours sans enregistrement existant pour éviter la double-création.
    // On prend la plus récente créée dans les 6 dernières heures qui est encore en attente de l'audio.
    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
    let meeting = await this.meetingRepository.findOne({
      where: {
        platform: PlatformType.ZOOM,
        status: MeetingStatus.IN_PROGRESS,
      },
      order: { createdAt: 'DESC' },
      relations: ['recording'],
    });

    // Réutiliser seulement si la réunion n'a pas encore d'enregistrement associé
    // et a été créée récemment (dans les 6h)
    const isReusable =
      meeting &&
      !meeting.recording &&
      meeting.createdAt &&
      new Date(meeting.createdAt) >= sixHoursAgo;

    if (isReusable) {
      console.log(`[Zoom Watcher] Réutilisation de la réunion existante: ${meeting!.id} (${meeting!.title})`);
    } else {
      console.log(`[Zoom Watcher] Aucune réunion Zoom en cours trouvée. Création d'une nouvelle réunion: "${title}"`);
      meeting = await this.meetingsService.create(defaultUser, {
        title,
        status: MeetingStatus.IN_PROGRESS,
        platform: PlatformType.ZOOM,
      });
    }

    // At this point meeting is always defined (either reused or newly created)
    const resolvedMeeting = meeting!;

    const extension = file.originalname.split('.').pop() || 'm4a';
    const objectName = `zoom_${resolvedMeeting.id}.${extension}`;

    try {
      await this.minioClient.putObject('recordings', objectName, file.buffer, file.size, { 'Content-Type': file.mimetype });
    } catch (error) {
      console.error('MinIO Upload Error (Zoom Watcher):', error);
      throw new BadRequestException("Erreur lors de l'upload sur MinIO");
    }

    const minioUrl = `http://${this.configService.get('MINIO_ENDPOINT')}:${this.configService.get('MINIO_PORT')}/recordings/${objectName}`;
    
    await this.recordingsService.createFromWebhook(resolvedMeeting.id, minioUrl, objectName, resolvedMeeting.id);

    return { success: true, message: 'Fichier Zoom reçu et traitement démarré.', meetingId: resolvedMeeting.id };
  }
}
