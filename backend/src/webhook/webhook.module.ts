import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller';
import { WebhookService } from './webhook.service';
import { RecordingsModule } from '../recordings/recordings.module';
import { MeetingsModule } from 'src/meetings/meetings.module';

@Module({
  imports: [RecordingsModule, MeetingsModule],
  controllers: [WebhookController],
  providers: [WebhookService],
})
export class WebhookModule {}
