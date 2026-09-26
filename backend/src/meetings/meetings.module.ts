import { Module } from '@nestjs/common';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { MeetingsSchedulerService } from './meetings-scheduler.service';
import { Meeting } from './meeting.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecordingsModule } from '../recordings/recordings.module';
import { NotesModule } from '../notes/notes.module';
import { MailerModule } from '../mailer/mailer.module';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Meeting]),
    RecordingsModule,
    NotesModule,
    MailerModule,
    UsersModule,
    NotificationsModule,
    ActivityLogsModule,
  ],
  controllers: [MeetingsController],
  providers: [MeetingsService, MeetingsSchedulerService],
  exports: [MeetingsService],
})
export class MeetingsModule {}
