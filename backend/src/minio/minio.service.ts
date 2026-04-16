import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Minio from 'minio';

@Injectable()
export class MinioService {
  private minioClient: Minio.Client;
  private bucketName: string;

  constructor(private configService: ConfigService) {
    this.minioClient = new Minio.Client({
      endPoint: this.configService.get('MINIO_ENDPOINT', 'localhost'),
      port: parseInt(this.configService.get('MINIO_PORT', '9000')),
      useSSL: false,
      accessKey: this.configService.get('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: this.configService.get('MINIO_SECRET_KEY', 'minioadmin123'),
    });
    this.bucketName = this.configService.get('MINIO_BUCKET', 'recordings');
  }

  /**
   * Génère une URL signée valide pendant 4 heures
   */
  async getPresignedUrl(objectName: string): Promise<string> {
    // On utilise directement await (Promise) sans callback
    const url = await this.minioClient.presignedGetObject(
      this.bucketName,
      objectName,
      14400 // Expiration en secondes
    );

    // Remplacement pour le navigateur
    return url.replace('jitsi-pfe-minio-1', 'localhost');
}

  /**
   * Extrait le nom du fichier (objectName) depuis une URL MinIO complète
   * Ex: http://localhost:9000/recordings/mon-fichier.mp4 -> mon-fichier.mp4
   */
  extractObjectNameFromUrl(minioUrl: string): string {
    try {
      const url = new URL(minioUrl);
      // Supprime le premier slash et le nom du bucket s'il est dans le path
      // Format typique: /recordings/nomfichier.mp4
      const pathParts = url.pathname.split('/');
      // On retourne la dernière partie (le nom du fichier)
      return pathParts[pathParts.length - 1];
    } catch (e) {
      // Si l'URL est malformée ou déjà juste le nom
      return minioUrl.replace(/^.*\/recordings\//, '');
    }
  }
}