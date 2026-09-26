import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subject } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { Notification, NotificationType } from './notification.entity';
import { User } from '../users/user.entity';

// ─── SSE event shape ──────────────────────────────────────────────────────────
export interface SseNotificationEvent {
  userId: string;
  notification: Notification;
}

@Injectable()
export class NotificationsService {
  // Subject global : toutes les notifications nouvellement créées y transitent
  private readonly notificationSubject = new Subject<SseNotificationEvent>();

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
  ) {}

  // ── Création ─────────────────────────────────────────────────────────────────
  async create(
    userId: string,
    data: {
      title: string;
      message: string;
      type: NotificationType;
      link?: string;
    },
  ): Promise<Notification> {
    const notification = this.notificationRepository.create({
      ...data,
      user: { id: userId } as User,
      isRead: false,
    });
    const saved = await this.notificationRepository.save(notification);

    // Émettre l'événement SSE pour le bon utilisateur
    this.notificationSubject.next({ userId, notification: saved });

    return saved;
  }

  // ── SSE stream pour un utilisateur ───────────────────────────────────────────
  /**
   * Retourne un Observable filtré sur userId.
   * NestJS @Sse() consomme directement cet Observable.
   */
  getStreamForUser(userId: string) {
    return this.notificationSubject.pipe(
      filter((event) => event.userId === userId),
      map((event) => ({
        data: event.notification, // envoyé comme "data: {...}\n\n" SSE
        type: 'notification', // champ "event:" SSE
      })),
    );
  }

  // ── Lecture ───────────────────────────────────────────────────────────────────
  async findAllForUser(userId: string): Promise<Notification[]> {
    return this.notificationRepository.find({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });
  }

  async markAsRead(id: string, userId: string): Promise<Notification> {
    const notification = await this.notificationRepository.findOne({
      where: { id, user: { id: userId } },
    });

    if (!notification) {
      throw new NotFoundException('Notification non trouvée');
    }

    notification.isRead = true;
    return this.notificationRepository.save(notification);
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationRepository.update(
      { user: { id: userId }, isRead: false },
      { isRead: true },
    );
  }
}
