import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MeetingsModule } from '../meetings/meetings.module';
import { RecordingsModule } from '../recordings/recordings.module';
import { UsersModule } from '../users/users.module';
import { IntegrationsService } from './integrations.service';
import { IntegrationsController } from './integrations.controller';
import { ZoomController } from './zoom.controller';
import { ZoomService } from './zoom.service';
import { ZoomCalendarService } from './zoom-calendar.service';
import { Integration } from './integration.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Integration, Meeting, User]),
    MeetingsModule,
    RecordingsModule,
    UsersModule,
  ],
  controllers: [IntegrationsController, ZoomController],
  providers: [IntegrationsService, ZoomService, ZoomCalendarService],
  exports: [IntegrationsService, ZoomService, ZoomCalendarService],
})
export class IntegrationsModule {}
