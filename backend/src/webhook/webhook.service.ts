import { Injectable, Logger } from '@nestjs/common';
import { RecordingsService } from '../recordings/recordings.service';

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

  constructor(private readonly recordingsService: RecordingsService) { }

  async handleMinioEvent(event: MinioEvent): Promise<any> {
    const { EventName, Records } = event;

    this.logger.log(`Received MinIO event: ${EventName}`);

    if (!Records || Records.length === 0) {
      this.logger.warn('No records in event payload');
      return { received: true };
    }

    const key = Records[0]?.s3?.object?.key;

    if (!key?.match(/\.(mp4|mp3|wav|m4a)$/i)) {
      this.logger.warn(`Not an MP4 file, ignored: ${key}`);
      return { received: true, message: 'Not an MP4, ignored' };
    }

    if (EventName === 's3:ObjectCreated:Put' ||
      EventName === 's3:ObjectCreated:CompleteMultipartUpload' || EventName === 's3:ObjectCreated:Copy') {

      const sessionId = key.replace('.mp4', '');
      const minioUrl = `http://localhost:9000/recordings/${key}`;

      this.logger.log(`New recording detected: ${sessionId}`);

      // 1. Sauvegarder en PostgreSQL + 2. Ajouter dans queue Redis
      const recording = await this.recordingsService.createFromWebhook(
        sessionId,
        minioUrl,
        key,
      );

      this.logger.log(`Recording saved in DB: ${recording.id}`);
      return { received: true, recordingId: recording.id, key };
    }

    return { received: true, message: 'Event ignored' };
  }
}