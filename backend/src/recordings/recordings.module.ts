import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { RecordingsController } from './recordings.controller';
import { RecordingsService } from './recordings.service';
import { Recording } from './recording.entity';
import { TranscriptSegment } from './transcript-segment.entity';
import { MinioService } from '../minio/minio.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Recording, TranscriptSegment]),
    BullModule.registerQueue({ name: 'transcription' }),
    BullModule.registerQueue({ name: 'summary' }),
    BullModule.registerQueue({ name: 'semantic' }),
    BullModule.registerQueue({ name: 'vectorize' }),
    NotificationsModule,
    SettingsModule,
  ],
  controllers: [RecordingsController],
  providers: [RecordingsService, MinioService],
  exports: [RecordingsService],
})
export class RecordingsModule { }

