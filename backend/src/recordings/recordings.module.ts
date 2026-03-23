import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { RecordingsController } from './recordings.controller';
import { RecordingsService } from './recordings.service';
import { Recording } from './recording.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Recording]),
    BullModule.registerQueue({ name: 'transcription' }),
    BullModule.registerQueue({ name: 'summary' }),
    BullModule.registerQueue({ name: 'semantic' }),
  ],
  controllers: [RecordingsController],
  providers: [RecordingsService],
  exports: [RecordingsService],
})
export class RecordingsModule { }
