import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { NotesService } from './notes.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Request } from 'express';
import { User } from '../users/user.entity';

interface UploadedFileLike {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

interface RequestWithUser extends Request {
  user: User;
}

@Controller('notes')
@UseGuards(JwtAuthGuard)
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Get()
  getMyNotes(@Req() req: RequestWithUser) {
    return this.notesService.getNotesForUser(req.user);
  }

  @Get('meeting/:meetingId')
  getMeetingNotes(
    @Param('meetingId') meetingId: string,
    @Req() req: RequestWithUser,
  ) {
    return this.notesService.getMeetingNotes(meetingId, req.user);
  }

  @Post('meeting/:meetingId')
  @UseInterceptors(FilesInterceptor('files', 10)) // Max 10 fichiers
  async createNote(
    @Param('meetingId') meetingId: string,
    @Body('content') content: string,
    @UploadedFiles() files: UploadedFileLike[],
    @Req() req: RequestWithUser,
  ) {
    return this.notesService.createNote(meetingId, content, req.user, files);
  }

  @Patch(':id')
  @UseInterceptors(FilesInterceptor('files', 10)) // Max 10 fichiers
  async updateNote(
    @Param('id') id: string,
    @Body('content') content: string,
    @UploadedFiles() files: UploadedFileLike[],
    @Req() req: RequestWithUser,
  ) {
    return this.notesService.updateNote(id, content, req.user, files);
  }

  @Delete(':id')
  deleteNote(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.notesService.deleteNote(id, req.user);
  }

  @Delete(':id/files/:fileId')
  deleteNoteFile(
    @Param('id') id: string,
    @Param('fileId') fileId: string,
    @Req() req: RequestWithUser,
  ) {
    return this.notesService.deleteNote(id, req.user, fileId);
  }
}
