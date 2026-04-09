import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { RecordingsController } from './recordings.controller';
import { RecordingsService } from './recordings.service';
import { Recording } from './recording.entity';
import { MinioService } from '../minio/minio.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Recording, MinioService]),
    BullModule.registerQueue({ name: 'transcription' }),
    BullModule.registerQueue({ name: 'summary' }),
    BullModule.registerQueue({ name: 'semantic' }),
  ],
  controllers: [RecordingsController],
  providers: [RecordingsService, MinioService],
  exports: [RecordingsService],
})
export class RecordingsModule { }
