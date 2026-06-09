import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { Meeting, MeetingStatus } from './meeting.entity';
import { MailerService } from '../mailer/mailer.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notification.entity';

@Injectable()
export class MeetingsSchedulerService {
  private readonly logger = new Logger(MeetingsSchedulerService.name);

  constructor(
    @InjectRepository(Meeting)
    private readonly meetingRepository: Repository<Meeting>,
    private readonly mailerService: MailerService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Tâche planifiée qui s'exécute toutes les 5 minutes.
   * Recherche les réunions débutant dans les 30 prochaines minutes
   * et envoie les rappels par email ainsi que les notifications en base.
   */
  @Cron('*/5 * * * *')
  async handleMeetingReminders(): Promise<void> {
    this.logger.debug('🔔 [SCHEDULER] Starting meeting reminder job...');

    try {
      const now = new Date();
      const in30Minutes = new Date(now.getTime() + 30 * 60 * 1000);

      // Rechercher les réunions qui :
      // 1. Sont scheduled
      // 2. Débutent dans les 30 prochaines minutes
      // 3. N'ont pas encore envoyé le rappel (reminder30MinSent = false)
      const meetingsToRemind = await this.meetingRepository.find({
        where: {
          status: MeetingStatus.SCHEDULED,
          reminder30MinSent: false,
          startTime: MoreThanOrEqual(now) && LessThanOrEqual(in30Minutes),
        },
        relations: ['participants', 'organizer'],
      });

      if (meetingsToRemind.length === 0) {
        this.logger.debug('📭 [SCHEDULER] No meetings to remind.');
        return;
      }

      this.logger.log(
        `📢 [SCHEDULER] Found ${meetingsToRemind.length} meeting(s) to remind.`,
      );

      // Pour chaque réunion
      for (const meeting of meetingsToRemind) {
        const recipientIds = new Set<string>();

        // Ajouter l'organisateur
        if (meeting.organizer) {
          recipientIds.add(meeting.organizer.id);
        }

        // Ajouter les participants
        if (meeting.participants && meeting.participants.length > 0) {
          meeting.participants.forEach((p) => recipientIds.add(p.id));
        }

        // Envoyer les emails et créer les notifications
        for (const userId of recipientIds) {
          try {
            // Trouver l'utilisateur complet (pour les détails du mail)
            let user;
            if (meeting.organizer && meeting.organizer.id === userId) {
              user = meeting.organizer;
            } else {
              user = meeting.participants.find((p) => p.id === userId);
            }

            if (!user) {
              this.logger.warn(
                `⚠️ User ${userId} not found in meeting participants`,
              );
              continue;
            }

            // 1. Envoyer l'email de rappel
            await this.mailerService.sendMeetingReminder(user, meeting);

            // 2. Créer la notification en base
            await this.notificationsService.create(userId, {
              title: `Rappel : ${meeting.title}`,
              message: `Votre réunion commence dans 30 minutes.`,
              type: NotificationType.MEETING_REMINDER,
              link: `/meeting/${meeting.id}`,
            });

            this.logger.debug(
              `✅ Reminder sent to user ${userId} for meeting ${meeting.id}`,
            );
          } catch (error) {
            this.logger.error(
              `❌ Failed to send reminder to user ${userId}: ${error.message}`,
            );
          }
        }

        // 3. Mettre à jour le flag reminder30MinSent
        try {
          await this.meetingRepository.update(meeting.id, {
            reminder30MinSent: true,
          });
          this.logger.log(
            `✅ [SCHEDULER] Reminder flag updated for meeting ${meeting.id}`,
          );
        } catch (error) {
          this.logger.error(
            `❌ Failed to update reminder flag for meeting ${meeting.id}: ${error.message}`,
          );
        }
      }

      this.logger.log('✅ [SCHEDULER] Meeting reminder job completed successfully.');
    } catch (error) {
      this.logger.error(
        `❌ [SCHEDULER] Meeting reminder job failed: ${error.message}`,
      );
    }
  }
}
