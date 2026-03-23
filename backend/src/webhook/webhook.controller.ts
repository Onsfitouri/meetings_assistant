import { Controller, Post, Body, HttpCode, Logger } from '@nestjs/common';
import { WebhookService, MinioEvent } from './webhook.service';

@Controller('webhook')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly webhookService: WebhookService) { }

  @Post('minio')
  @HttpCode(200)
  async handleMinio(@Body() event: MinioEvent) {
    this.logger.log('POST /webhook/minio received');
    return this.webhookService.handleMinioEvent(event);
  }
}