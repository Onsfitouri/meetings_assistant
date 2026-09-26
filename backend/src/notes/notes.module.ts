import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotesService } from './notes.service';
import { NotesController } from './notes.controller';
import { Note } from './note.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { MinioService } from '../minio/minio.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Note, Meeting, User]),
    NotificationsModule,
  ],
  providers: [NotesService, MinioService],
  controllers: [NotesController],
  exports: [NotesService],
})
export class NotesModule {}
