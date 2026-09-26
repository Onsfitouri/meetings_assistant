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
   * Génère une URL signée valide pendant la durée spécifiée.
   * @param objectName  Nom de l'objet dans le bucket
   * @param bucket      Bucket cible (par défaut : recordings)
   * @param expiry      Durée de validité en secondes (par défaut : 4 h)
   */
  async getPresignedUrl(
    objectName: string,
    bucket?: string,
    expiry = 14400,
  ): Promise<string> {
    const targetBucket = bucket || this.bucketName;
    const url = await this.minioClient.presignedGetObject(
      targetBucket,
      objectName,
      expiry,
    );

    // Remplacement pour le navigateur (dev local)
    return url.replace('jitsi-pfe-minio-1', 'localhost');
  }

  /**
   * Upload un fichier (buffer) dans le bucket spécifié.
   */
  async uploadFile(
    objectName: string,
    buffer: Buffer,
    mimeType: string,
    bucket?: string,
  ): Promise<void> {
    const targetBucket = bucket || this.bucketName;
    await this.ensureBucket(targetBucket);
    await this.minioClient.putObject(
      targetBucket,
      objectName,
      buffer,
      buffer.length,
      {
        'Content-Type': mimeType,
      },
    );
  }

  /**
   * Supprime un objet du bucket spécifié.
   */
  async deleteFile(objectName: string, bucket?: string): Promise<void> {
    const targetBucket = bucket || this.bucketName;
    await this.minioClient.removeObject(targetBucket, objectName);
  }

  /**
   * Crée le bucket s'il n'existe pas encore.
   */
  private async ensureBucket(bucket: string): Promise<void> {
    const exists = await this.minioClient.bucketExists(bucket);
    if (!exists) {
      await this.minioClient.makeBucket(bucket);
    }
  }

  /**
   * Extrait le nom du fichier (objectName) depuis une URL MinIO complète
   * Ex: http://localhost:9000/recordings/mon-fichier.mp4 -> mon-fichier.mp4
   */
  extractObjectNameFromUrl(minioUrl: string): string {
    try {
      const url = new URL(minioUrl);
      const pathParts = url.pathname.split('/');
      return pathParts[pathParts.length - 1];
    } catch (e) {
      return minioUrl.replace(/^.*\/recordings\//, '');
    }
  }
}
