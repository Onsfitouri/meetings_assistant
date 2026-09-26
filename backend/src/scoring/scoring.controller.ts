import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ScoringService } from './scoring.service';
import { CreateScoreDto } from './scoring.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../users/role.enum';

@Controller('scoring')
export class ScoringController {
  constructor(private readonly scoringService: ScoringService) {}

  /**
   * POST /scoring
   * Callback interne appelé par le Python scoring_worker.
   * Pas de garde JWT (appel machine-à-machine).
   */
  @Post()
  async create(@Body() dto: CreateScoreDto) {
    return this.scoringService.saveScores(dto);
  }

  /**
   * GET /scoring/dashboard?teamId=<uuid>
   * Dashboard agrégé, scopé selon le rôle :
   *   - ADMIN          → tout le système (ou filtre par teamId si fourni)
   *   - TEAM_LEAD      → réunions de son équipe uniquement
   *   - EMPLOYEE       → réunions de son équipe uniquement
   */
  @UseGuards(JwtAuthGuard)
  @Get('dashboard')
  async getDashboard(@Request() req, @Query('teamId') teamId?: string) {
    return this.scoringService.getDashboardForUser(req.user, teamId);
  }

  /**
   * GET /scoring/my-recordings
   * Liste des réunions de l'utilisateur connecté avec leurs badges IA.
   * Utilisé par le tab "Mes Réunions" du dashboard.
   */
  @UseGuards(JwtAuthGuard)
  @Get('my-recordings')
  async getMyRecordings(@Request() req) {
    return this.scoringService.getUserRecordingsSummary(req.user);
  }

  /**
   * GET /scoring/teams
   * Liste des équipes avec leur nombre de réunions (pour le filtre admin).
   * Réservé à l'admin.
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get('teams')
  async getTeams() {
    return this.scoringService.getTeamsForFilter();
  }

  /**
   * GET /scoring/recording/:id
   * Scores détaillés d'une réunion spécifique — vérifie l'accès de l'user.
   */
  @UseGuards(JwtAuthGuard)
  @Get('recording/:id')
  async getByRecording(@Param('id') id: string, @Request() req) {
    return this.scoringService.getByRecording(id, req.user);
  }

  /**
   * GET /scoring/rag/:chatId
   * Score RAG pour un chat spécifique.
   */
  @UseGuards(JwtAuthGuard)
  @Get('rag/:chatId')
  async getByChat(@Param('chatId') chatId: string) {
    return this.scoringService.getByChat(chatId);
  }
}
