import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Patch,
  Delete,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ClientsService } from './clients.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/role.enum';

@Controller('clients')
@UseGuards(JwtAuthGuard, RolesGuard) // Toutes les routes nécessitent une authentification
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() body: { name: string }) {
    return this.clientsService.create(body.name);
  }

  @Get()
  // Tous les utilisateurs authentifiés peuvent lister les clients (pour la visibilité organisationnelle)
  findAll() {
    return this.clientsService.findAll();
  }

  @Get(':id')
  // Tous les utilisateurs authentifiés peuvent voir un client
  findOne(@Param('id') id: string) {
    return this.clientsService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id') id: string, @Body() body: { name: string }) {
    return this.clientsService.update(id, body.name);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.clientsService.remove(id);
  }
}
