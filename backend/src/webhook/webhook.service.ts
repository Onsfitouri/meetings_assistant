import { Injectable, Logger } from '@nestjs/common';
import { RecordingsService } from '../recordings/recordings.service';
import { MeetingsService } from '../meetings/meetings.service';
import { Meeting } from '../meetings/meeting.entity';
import { MeetingStatus } from '../meetings/meeting.entity';

export interface MinioEvent {
  EventName: string;
  Records: Array<{
    s3: {
      object: {
        key: string;
        size?: number;
        eTag?: string;
      };
    };
  }>;
}

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly recordingsService: RecordingsService,
    private readonly meetingsService: MeetingsService,
  ) {}

  async handleMinioEvent(event: MinioEvent): Promise<any> {
    const { EventName, Records } = event;

    this.logger.log(`Received MinIO event: ${EventName}`);

    if (!Records || Records.length === 0) {
      this.logger.warn('No records in event payload');
      return { received: true };
    }

    const key = Records[0]?.s3?.object?.key;

    if (!key?.match(/\.(mp4|mp3|wav|m4a)$/i)) {
      this.logger.warn(`Not a supported file, ignored: ${key}`);
      return { received: true, message: 'Not a supported file, ignored' };
    }

    if (
      EventName === 's3:ObjectCreated:Put' ||
      EventName === 's3:ObjectCreated:CompleteMultipartUpload' ||
      EventName === 's3:ObjectCreated:Copy'
    ) {
      // 1. Extraction du sessionId (nom du fichier sans extension)
      const sessionId = key.replace(/\.(mp4|mp3|wav|m4a)$/i, '');
      const minioUrl = `http://localhost:9000/recordings/${key}`;

      this.logger.log(`Processing recording for session: ${sessionId}`);

      // 2. Chercher la Meeting correspondante
      let meeting: Meeting | null = null;
      try {
        // Nous devrons créer une méthode findOneByJitsiRoomName dans MeetingsService
        meeting = await this.meetingsService.findBySessionId(sessionId);

        if (meeting) {
          this.logger.log(`Found associated meeting: ${meeting.id}`);
          // Mise à jour du statut de la réunion
          await this.meetingsService.updateStatus(
            meeting.id,
            MeetingStatus.IN_PROGRESS,
          );
        } else {
          this.logger.warn(
            `No meeting found for sessionId: ${sessionId}. Creating orphan recording.`,
          );
        }
      } catch (e) {
        this.logger.error(`Error finding meeting: ${e.message}`);
      }

      // 3. Créer l'enregistrement et l'associer
      const recording = await this.recordingsService.createFromWebhook(
        sessionId,
        minioUrl,
        key,
        meeting ? meeting.id : undefined,
      );

      this.logger.log(`Recording saved in DB: ${recording.id}`);
      return {
        received: true,
        recordingId: recording.id,
        key,
        meetingId: meeting?.id,
      };
    }

    return { received: true, message: 'Event ignored' };
  }
}
