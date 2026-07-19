import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';

const MAX_ATTEMPTS = 5;           // tentatives max
const WINDOW_SECONDS = 15 * 60;  // fenêtre de 15 minutes
const BLOCK_SECONDS  = 15 * 60;  // durée de blocage = 15 minutes

export interface BruteForceResult {
  blocked: boolean;
  attemptsLeft: number;
  retryAfterSeconds?: number;
}

@Injectable()
export class BruteForceService implements OnModuleInit, OnModuleDestroy {
  private client: RedisClientType;

  constructor(private configService: ConfigService) {
    this.client = createClient({
      socket: {
        host: this.configService.get<string>('REDIS_HOST', 'localhost'),
        port: this.configService.get<number>('REDIS_PORT', 6379),
      },
    }) as RedisClientType;

    this.client.on('error', (err) =>
      console.error('[BruteForce] Redis error:', err),
    );
  }

  async onModuleInit() {
    await this.client.connect();
  }

  async onModuleDestroy() {
    await this.client.quit();
  }

  private key(ip: string): string {
    return `login_attempts:${ip}`;
  }

  private blockKey(ip: string): string {
    return `login_block:${ip}`;
  }

  /**
   * Vérifie si l'IP est bloquée avant une tentative.
   * Retourne { blocked: true, retryAfterSeconds } si bloquée.
   */
  async check(ip: string): Promise<BruteForceResult> {
    const ttl = await this.client.ttl(this.blockKey(ip));
    if (ttl > 0) {
      return { blocked: true, attemptsLeft: 0, retryAfterSeconds: ttl };
    }
    const attempts = parseInt((await this.client.get(this.key(ip))) || '0', 10);
    return {
      blocked: false,
      attemptsLeft: Math.max(0, MAX_ATTEMPTS - attempts),
    };
  }

  /**
   * Enregistre un échec de connexion.
   * Retourne l'état mis à jour (bloqué ou non).
   */
  async recordFailure(ip: string): Promise<BruteForceResult> {
    const attemptsKey = this.key(ip);

    const newCount = await this.client.incr(attemptsKey);

    // Définir TTL à la première tentative
    if (newCount === 1) {
      await this.client.expire(attemptsKey, WINDOW_SECONDS);
    }

    if (newCount >= MAX_ATTEMPTS) {
      // Poser un verrou de blocage
      await this.client.set(this.blockKey(ip), '1', { EX: BLOCK_SECONDS });
      await this.client.del(attemptsKey);
      return { blocked: true, attemptsLeft: 0, retryAfterSeconds: BLOCK_SECONDS };
    }

    return { blocked: false, attemptsLeft: MAX_ATTEMPTS - newCount };
  }

  /**
   * Réinitialise le compteur après un succès.
   */
  async reset(ip: string): Promise<void> {
    await this.client.del(this.key(ip));
    await this.client.del(this.blockKey(ip));
  }
}
