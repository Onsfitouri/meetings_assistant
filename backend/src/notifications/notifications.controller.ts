import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Req,
  UseGuards,
  Sse,
  Res,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { NotificationsService } from './notifications.service';
import { Request, Response } from 'express';
import { User } from '../users/user.entity';
import { Observable } from 'rxjs';

interface RequestWithUser extends Request {
  user: User;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /**
   * SSE endpoint — connexion persistante, pousse les nouvelles notifications
   * en temps réel sans que le client ait besoin de re-requêter.
   *
   * Le client se connecte une seule fois avec :
   *   const es = new EventSource('/notifications/stream', { headers: { Authorization: 'Bearer ...' } })
   *
   * Chaque nouvelle notification est reçue instantanément.
   */
  @Sse('stream')
  stream(@Req() req: RequestWithUser): Observable<MessageEvent> {
    // Heartbeat toutes les 25 secondes pour garder la connexion vivante
    // (les proxies ferment les connexions inactives après ~30s)
    const heartbeat$ = new Observable<MessageEvent>((observer) => {
      const interval = setInterval(() => {
        observer.next({ data: ':heartbeat' } as unknown as MessageEvent);
      }, 25_000);
      return () => clearInterval(interval);
    });

    // Merge notifications + heartbeat
    const { merge } = require('rxjs');
    return merge(
      this.notificationsService.getStreamForUser(req.user.id),
      heartbeat$,
    );
  }

  @Get()
  async getNotifications(@Req() req: RequestWithUser) {
    return this.notificationsService.findAllForUser(req.user.id);
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.notificationsService.markAsRead(id, req.user.id);
  }

  @Post('read-all')
  async markAllAsRead(@Req() req: RequestWithUser) {
    await this.notificationsService.markAllAsRead(req.user.id);
    return { success: true };
  }
}
