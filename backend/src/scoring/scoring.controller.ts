import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ScoringService } from './scoring.service';
import { CreateScoreDto } from './scoring.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('scoring')
export class ScoringController {
  constructor(private readonly scoringService: ScoringService) {}

  /**
   * POST /scoring
   * Callback appelé par le Python scoring_worker.py
   * Pas de garde JWT car appel interne (worker → NestJS)
   */
  @Post()
  async create(@Body() dto: CreateScoreDto) {
    return this.scoringService.saveScores(dto);
  }

  /**
   * GET /scoring/dashboard
   * Tableau de bord global des KPIs IA (requiert authentification)
   */
  @UseGuards(JwtAuthGuard)
  @Get('dashboard')
  async getDashboard() {
    return this.scoringService.getDashboard();
  }

  /**
   * GET /scoring/recording/:id
   * Scores détaillés pour une réunion spécifique
   */
  @UseGuards(JwtAuthGuard)
  @Get('recording/:id')
  async getByRecording(@Param('id') id: string) {
    return this.scoringService.getByRecording(id);
  }

  /**
   * GET /scoring/rag/:chatId
   * Score RAG pour un chat spécifique
   */
  @UseGuards(JwtAuthGuard)
  @Get('rag/:chatId')
  async getByChat(@Param('chatId') chatId: string) {
    return this.scoringService.getByChat(chatId);
  }
}
