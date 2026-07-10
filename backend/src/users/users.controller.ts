import { Controller, Get, Param, UseGuards, Post, Body, Patch, Delete, Req } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from './role.enum';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get()
  @Roles(UserRole.ADMIN)
  findAll() {
    return this.usersService.findAll();
  }

  @UseGuards(JwtAuthGuard)
  @Get('team')
  findTeamMembers(@Req() req) {
    if (!req.user.team) return [];
    return this.usersService.findByTeam(req.user.team.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get(':id')
  @Roles(UserRole.ADMIN)
  findOne(@Param('id') id: string) {
    return this.usersService.findById(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() body: { 
    name: string; 
    email: string; 
    password: string; 
    role: UserRole;
    departmentId?: string;
    teamId?: string;
  }) {
    return this.usersService.create(body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id') id: string, @Body() body: { 
    name?: string; 
    email?: string; 
    role?: UserRole;
    departmentId?: string;
    teamId?: string;
    password?: string; // Optionnel : si l'admin veut reset le mdp
  }) {
    return this.usersService.update(id, body);
  }
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch(':id/toggle-active')
  @Roles(UserRole.ADMIN)
  toggleActive(@Param('id') id: string) {
    return this.usersService.toggleActive(id);
  }

  @Get('setup/:token')
  verifyToken(@Param('token') token: string) {
    return this.usersService.verifySetupToken(token);
  }

  @Post('setup/:token')
  setupAccount(@Param('token') token: string, @Body() body: { password: string }) {
    return this.usersService.setupAccount(token, body.password);
  }
}

