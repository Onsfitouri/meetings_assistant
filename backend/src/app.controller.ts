import { Controller, Get, Param, Res } from '@nestjs/common';
import { AppService } from './app.service';
import { Response } from 'express';
import { MinioService } from './minio/minio.service';

/** Nom du bucket MinIO dédié aux fichiers de notes */
const NOTES_BUCKET = 'notes';

/** Durée de validité des URLs pré-signées : 24 h */
const PRESIGNED_EXPIRY = 86400;

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly minioService: MinioService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('test')
  getTest(): string {
    return 'Test OK!';
  }

  @Get('health')
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  /**
   * Redirige vers une URL pré-signée MinIO pour servir le fichier.
   * Le navigateur reçoit le Content-Type correct automatiquement.
   */
  @Get('files/notes/:filename')
  async serveNoteFile(
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const presignedUrl = await this.minioService.getPresignedUrl(
      filename,
      NOTES_BUCKET,
      PRESIGNED_EXPIRY,
    );
    return res.redirect(presignedUrl);
  }
}
