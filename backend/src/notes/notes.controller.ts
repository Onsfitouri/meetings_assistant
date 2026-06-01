import { Controller, Get, Post, Patch, Delete, Param, Body, Req, UseGuards } from '@nestjs/common';
import { NotesService } from './notes.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Request } from 'express';
import { User } from '../users/user.entity';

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
  getMeetingNotes(@Param('meetingId') meetingId: string, @Req() req: RequestWithUser) {
    return this.notesService.getMeetingNotes(meetingId, req.user);
  }

  @Post('meeting/:meetingId')
  createNote(
    @Param('meetingId') meetingId: string,
    @Body('content') content: string,
    @Req() req: RequestWithUser,
  ) {
    return this.notesService.createNote(meetingId, content, req.user);
  }

  @Patch(':id')
  updateNote(
    @Param('id') id: string,
    @Body('content') content: string,
    @Req() req: RequestWithUser,
  ) {
    return this.notesService.updateNote(id, content, req.user);
  }

  @Delete(':id')
  deleteNote(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.notesService.deleteNote(id, req.user);
  }
}
