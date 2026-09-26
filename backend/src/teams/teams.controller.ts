import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { TeamsService } from './teams.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/role.enum';

@Controller('teams')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  create(
    @Body() body: { name: string; departmentId: string; clientId?: string },
  ) {
    return this.teamsService.create(
      body.name,
      body.departmentId,
      body.clientId,
    );
  }

  @Post('seed')
  @Roles(UserRole.ADMIN)
  seedHierarchy() {
    return this.teamsService.seedHierarchy();
  }

  @Get('my-team')
  getMyTeam(@Req() req) {
    return this.teamsService.getMyTeam(req.user);
  }

  @Get()
  findAll() {
    return this.teamsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.teamsService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRole.TEAM_LEAD, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() body: { name?: string; departmentId?: string; clientId?: string },
    @Req() req,
  ) {
    if (req.user.role === UserRole.TEAM_LEAD && req.user.team?.id !== id) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que votre propre équipe',
      );
    }
    return this.teamsService.update(id, body);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.teamsService.remove(id);
  }
}
