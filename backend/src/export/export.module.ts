import { Module } from '@nestjs/common';
import { ExportService } from './export.service';
import { ExportController } from './export.controller';
import { IntegrationsModule } from '../integrations/integrations.module';
import { MeetingsModule } from '../meetings/meetings.module';

@Module({
  imports: [IntegrationsModule, MeetingsModule],
  controllers: [ExportController],
  providers: [ExportService],
})
export class ExportModule {}
