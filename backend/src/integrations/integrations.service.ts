import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Integration, IntegrationProvider } from './integration.entity';
import { encryptToken, decryptToken } from '../utils/crypto.util';

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    @InjectRepository(Integration)
    private readonly integrationRepository: Repository<Integration>,
  ) {}

  async saveIntegration(
    userId: string,
    provider: IntegrationProvider,
    accessToken: string,
    refreshToken?: string,
    metadata?: any,
  ): Promise<Integration> {
    let integration = await this.integrationRepository.findOne({
      where: { userId, provider },
    });

    const encryptedAccessToken = encryptToken(accessToken);
    const encryptedRefreshToken = refreshToken
      ? encryptToken(refreshToken)
      : undefined;

    if (integration) {
      integration.accessToken = encryptedAccessToken;
      integration.refreshToken = encryptedRefreshToken;
      integration.metadata = metadata;
    } else {
      integration = this.integrationRepository.create({
        userId,
        provider,
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        metadata,
      });
    }

    return this.integrationRepository.save(integration);
  }

  async getIntegration(
    userId: string,
    provider: IntegrationProvider,
  ): Promise<Integration | null> {
    const integration = await this.integrationRepository.findOne({
      where: { userId, provider },
    });

    if (integration) {
      integration.accessToken = decryptToken(integration.accessToken);
      if (integration.refreshToken) {
        integration.refreshToken = decryptToken(integration.refreshToken);
      }
    }

    return integration;
  }

  async removeIntegration(
    userId: string,
    provider: IntegrationProvider,
  ): Promise<void> {
    await this.integrationRepository.delete({ userId, provider });
  }

  async getConnectedProviders(userId: string): Promise<IntegrationProvider[]> {
    const integrations = await this.integrationRepository.find({
      where: { userId },
      select: ['provider'],
    });
    return integrations.map((i) => i.provider);
  }
}
