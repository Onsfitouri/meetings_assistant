// src/meetings/meetings.controller.ts
import { Controller, Get, Post, Body, Param, UseGuards, Req } from '@nestjs/common';
import { MeetingsService } from './meetings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Meeting } from './meeting.entity';
import { Request } from 'express';
import { User } from '../users/user.entity';

// Interface pour typer la requête
interface RequestWithUser extends Request {
  user: User;
}

@Controller('meetings')
@UseGuards(JwtAuthGuard) // Protéger toutes les routes de ce contrôleur
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Get()
  findAll(@Req() req: RequestWithUser) {
    // On passe l'utilisateur connecté au service pour filtrer les données
    return this.meetingsService.findAll(req.user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.meetingsService.findOne(id, req.user);
  }

  @Post()
  create(@Req() req: RequestWithUser, @Body() body: Partial<Meeting>) {
    return this.meetingsService.create(req.user, body);
  }
}