import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/role.enum';

@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private service: SettingsService) {}

  /**
   * GET /settings/my-prefs
   * Récupère les préférences personnalisées de l'utilisateur stockées en DB.
   */
  @Get('my-prefs')
  async getMyPrefs(@Request() req) {
    return this.service.getUserPrefs(req.user.id);
  }

  /**
   * POST /settings/my-prefs
   * Enregistre les préférences de l'utilisateur dans PostgreSQL.
   */
  @Post('my-prefs')
  async saveMyPrefs(@Request() req, @Body() body: Record<string, any>) {
    await this.service.saveUserPrefs(req.user.id, body);
    return { success: true };
  }

  /**
   * GET /settings/usage
   * Retourne les VRAIES statistiques d'utilisation calculées en temps réel depuis la DB.
   */
  @Get('usage')
  async getUsage(@Request() req) {
    return this.service.getRealUsage(req.user);
  }

  /**
   * GET /settings (Admin global)
   */
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get()
  findAll() {
    return this.service.findAll();
  }

  /**
   * POST /settings (Admin global)
   */
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post()
  update(@Body() body: { key: string; value: string }) {
    return this.service.update(body.key, body.value);
  }
}
