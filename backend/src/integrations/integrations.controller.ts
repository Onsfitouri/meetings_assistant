import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Req,
  UseGuards,
  Res,
  Query,
  BadRequestException,
  Body,
} from '@nestjs/common';
import { IntegrationsService } from './integrations.service';
import { IntegrationProvider } from './integration.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Response } from 'express';

@Controller('integrations')
@UseGuards(JwtAuthGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get('status')
  async getStatus(@Req() req: any) {
    const userId = req.user.id;
    const providers =
      await this.integrationsService.getConnectedProviders(userId);
    return {
      connected: providers,
    };
  }

  @Delete(':provider')
  async disconnect(
    @Req() req: any,
    @Param('provider') provider: IntegrationProvider,
  ) {
    const userId = req.user.id;
    await this.integrationsService.removeIntegration(userId, provider);
    return { success: true };
  }

  @Post('slack/exchange')
  async exchangeSlackCode(@Req() req: any, @Body('code') code: string) {
    const userId = req.user.id;

    if (!code) {
      throw new BadRequestException("Code d'autorisation manquant.");
    }

    const clientId = process.env.SLACK_CLIENT_ID;
    const clientSecret = process.env.SLACK_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new BadRequestException('Configuration Slack serveur manquante.');
    }

    try {
      const { WebClient } = require('@slack/web-api');
      const slack = new WebClient();

      const response = await slack.oauth.v2.access({
        client_id: clientId,
        client_secret: clientSecret,
        code: code,
      });

      if (!response.ok || !response.access_token) {
        throw new BadRequestException("Échec de l'authentification Slack.");
      }

      const teamName = response.team?.name || 'Slack Workspace';

      await this.integrationsService.saveIntegration(
        userId,
        IntegrationProvider.SLACK,
        response.access_token,
        undefined, // pas de refresh token obligatoire pour les bot tokens standards
        { workspace: teamName, botUserId: response.bot_user_id },
      );

      return { success: true, workspace: teamName };
    } catch (error: any) {
      console.error('Slack OAuth Error:', error.data || error.message);
      throw new BadRequestException(
        "Impossible d'échanger le code avec Slack.",
      );
    }
  }
}
