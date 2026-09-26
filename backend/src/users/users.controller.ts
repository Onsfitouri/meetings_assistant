import {
  Controller,
  Get,
  Param,
  UseGuards,
  Post,
  Body,
  Patch,
  Delete,
  Req,
  Query,
} from '@nestjs/common';
import { Throttle, SkipThrottle } from '@nestjs/throttler';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from './role.enum';
import { PaginationDto } from '../common/dto/pagination.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ── ADMIN + HR : gestion globale des utilisateurs ──────────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get()
  @Roles(UserRole.HR, UserRole.ADMIN)
  findAll(@Query() pagination: PaginationDto) {
    return this.usersService.findAll(pagination);
  }

  // ── Tous les rôles authentifiés : membres de l'équipe courante ─────────────

  @UseGuards(JwtAuthGuard)
  @Get('team')
  findTeamMembers(@Req() req) {
    if (!req.user.team) return [];
    return this.usersService.findByTeam(req.user.team.id);
  }

  // ── TEAM_LEAD : détails enrichis des membres de son équipe ────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('team/details')
  @Roles(UserRole.TEAM_LEAD, UserRole.HR, UserRole.ADMIN)
  findTeamMembersDetailed(@Req() req) {
    if (!req.user.team) return [];
    return this.usersService.findByTeamDetailed(req.user.team.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get(':id')
  @Roles(UserRole.HR, UserRole.ADMIN)
  findOne(@Param('id') id: string) {
    return this.usersService.findById(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post()
  @Roles(UserRole.HR, UserRole.ADMIN)
  create(
    @Body()
    body: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      departmentId?: string;
      teamId?: string;
    },
  ) {
    return this.usersService.create(body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch(':id')
  @Roles(UserRole.HR, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      email?: string;
      role?: UserRole;
      departmentId?: string;
      teamId?: string;
      jobTitle?: string;
      password?: string; // Optionnel : si l'admin veut reset le mdp
    },
  ) {
    return this.usersService.update(id, body);
  }

  // ── ADMIN uniquement : suppression définitive ──────────────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }

  // ── ADMIN + HR : activation / désactivation (offboarding) ─────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch(':id/toggle-active')
  @Roles(UserRole.HR, UserRole.ADMIN)
  toggleActive(@Param('id') id: string) {
    return this.usersService.toggleActive(id);
  }

  // ── Invitation publique (setup token, pas de JWT requis) ──────────────────

  @Get('setup/:token')
  verifyToken(@Param('token') token: string) {
    return this.usersService.verifySetupToken(token);
  }

  @Post('setup/:token')
  setupAccount(
    @Param('token') token: string,
    @Body() body: { password: string },
  ) {
    return this.usersService.setupAccount(token, body.password);
  }
}
