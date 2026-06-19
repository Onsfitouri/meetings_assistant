import { Controller, Get, Post, Delete, Param, Req, UseGuards, Res, Query, BadRequestException, Body } from '@nestjs/common';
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
    const providers = await this.integrationsService.getConnectedProviders(userId);
    return {
      connected: providers,
    };
  }

  @Delete(':provider')
  async disconnect(@Req() req: any, @Param('provider') provider: IntegrationProvider) {
    const userId = req.user.id;
    await this.integrationsService.removeIntegration(userId, provider);
    return { success: true };
  }

  // Mock endpoint for testing since no OAuth app is configured yet
  @Post('mock-slack')
  async mockSlackConnection(@Req() req: any) {
    const userId = req.user.id;
    await this.integrationsService.saveIntegration(
      userId,
      IntegrationProvider.SLACK,
      'xoxp-mock-token-12345',
      undefined,
      { workspace: 'Mock Workspace' }
    );
    return { success: true };
  }
}
