import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MeetingsModule } from '../meetings/meetings.module';
import { RecordingsModule } from '../recordings/recordings.module';
import { UsersModule } from '../users/users.module';
import { IntegrationsService } from './integrations.service';
import { IntegrationsController } from './integrations.controller';
import { ZoomController } from './zoom.controller';
import { ZoomService } from './zoom.service';
import { Integration } from './integration.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Integration]),
    MeetingsModule,
    RecordingsModule,
    UsersModule
  ],
  controllers: [IntegrationsController, ZoomController],
  providers: [IntegrationsService, ZoomService],
  exports: [IntegrationsService, ZoomService],
})
export class IntegrationsModule {}
