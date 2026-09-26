import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { User } from '../users/user.entity';
import { Meeting } from '../meetings/meeting.entity';

@Injectable()
export class MailerService {
  private transporter: nodemailer.Transporter;
  private readonly logger = new Logger(MailerService.name);

  constructor(private configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: this.configService.get('MAIL_USER'),
        pass: this.configService.get('MAIL_PASS'),
      },
    });
  }

  async sendMeetingInvitation(user: User, meeting: Meeting) {
    const frontendUrl = this.configService.get(
      'FRONTEND_URL',
      'http://localhost:3001',
    );
    const meetingLink = `${frontendUrl}/meeting/${meeting.id}`;

    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 24px;">
           <h1 style="color: #0f172a; margin: 0; font-size: 20px; font-weight: 800;">Nouvelle Invitation à une Réunion</h1>
        </div>

        <div style="background: #f1f5f9; padding: 24px; border-radius: 12px; margin-bottom: 24px;">
          <h2 style="color: #6366f1; margin: 0 0 8px; font-size: 18px;">${meeting.title}</h2>
          <p style="color: #475569; font-size: 14px; margin: 0 0 16px;">Organisée par <strong>${meeting.organizer?.name || 'Un membre de votre équipe'}</strong></p>
          
          <div style="background: #ffffff; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
             <p style="margin: 0; font-size: 14px; color: #1e293b;">
                <strong>Date :</strong> ${
                  meeting.startTime
                    ? new Date(meeting.startTime).toLocaleString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : new Date(meeting.createdAt).toLocaleString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                }<br>
                <strong>Plateforme :</strong> ${meeting.platform.toUpperCase()}
             </p>
          </div>

          <div style="text-align: center; margin-top: 24px;">
            <a href="${meetingLink}" style="background: #6366f1; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px;">
              Rejoindre la réunion
            </a>
          </div>
        </div>

        <p style="color: #64748b; font-size: 13px; text-align: center; margin: 0;">
          Cette réunion sera automatiquement enregistrée et analysée par l'IA pour vous fournir un compte-rendu détaillé.
        </p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: this.configService.get(
          'MAIL_FROM',
          '"OnsFitouri" <fitourions@gmail.com>',
        ),
        to: user.email,
        subject: `Invitation : ${meeting.title}`,
        html,
      });
      this.logger.log(`Meeting invitation sent to ${user.email}`);
    } catch (error) {
      this.logger.error(
        `Failed to send meeting invitation to ${user.email}: ${error.message}`,
      );
    }
  }

  async sendInvitationEmail(user: User, token: string) {
    const frontendUrl = this.configService.get(
      'FRONTEND_URL',
      'http://localhost:3001',
    );
    const setupLink = `${frontendUrl}/setup-account?token=${token}`;

    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #0f172a; margin: 0; font-size: 24px; font-weight: 800;">Bienvenue chez <span style="color: #6366f1;">MeetMind</span></h1>
          <p style="color: #64748b; font-size: 14px;">Votre assistant intelligent de réunions</p>
        </div>

        <div style="background: #f8fafc; padding: 24px; border-radius: 12px; margin-bottom: 24px;">
          <p style="margin: 0 0 16px; color: #1e293b; font-size: 16px; font-weight: 600;">Bonjour ${user.name},</p>
          <p style="margin: 0 0 16px; color: #475569; font-size: 14px; line-height: 1.6;">
            Un compte a été créé pour vous sur la plateforme <strong>MeetMind</strong>. 
            Vous pouvez désormais accéder à vos transcriptions de réunions, synthèses automatiques et analyses sémantiques.
          </p>
          
          <div style="text-align: center; margin: 32px 0;">
            <a href="${setupLink}" style="background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; padding: 14px 28px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px; box-shadow: 0 4px 14px rgba(99, 102, 241, 0.3);">
              Configurer mon compte
            </a>
          </div>
          
          <p style="margin: 0; color: #94a3b8; font-size: 12px; text-align: center;">
            Ce lien est valable pendant 24 heures.
          </p>
        </div>

        <div style="padding: 0 20px;">
          <h2 style="color: #0f172a; font-size: 16px; font-weight: 700; margin-bottom: 12px;">Ce que vous pouvez faire avec MeetMind :</h2>
          <ul style="color: #475569; font-size: 13.5px; padding-left: 20px; margin: 0; line-height: 1.8;">
            <li>Visualiser les transcriptions mot-à-mot de vos réunions Jitsi.</li>
            <li>Consulter des résumés générés par IA en quelques secondes.</li>
            <li>Identifier les actions clés et les décisions prises.</li>
            <li>Rechercher dans l'historique de vos échanges via notre moteur sémantique.</li>
          </ul>
        </div>

        <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #f1f5f9; text-align: center;">
          <p style="color: #94a3b8; font-size: 12px; margin: 0;">
            Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: this.configService.get(
          'MAIL_FROM',
          '"OnsFitouri" <fitourions@gmail.com>',
        ),
        to: user.email,
        subject: 'Bienvenue sur MeetMind - Configurez votre compte',
        html,
      });
      this.logger.log(`Invitation email sent to ${user.email}`);
    } catch (error) {
      this.logger.error(
        `Failed to send email to ${user.email}: ${error.message}`,
      );
    }
  }

  async sendMeetingReminder(user: User, meeting: Meeting) {
    const frontendUrl = this.configService.get(
      'FRONTEND_URL',
      'http://localhost:3001',
    );
    const meetingLink = `${frontendUrl}/meeting/${meeting.id}`;

    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 24px;">
           <h1 style="color: #0f172a; margin: 0; font-size: 20px; font-weight: 800;">Rappel : Votre Réunion commence bientôt !</h1>
           <p style="color: #64748b; font-size: 14px; margin-top: 4px;">Votre réunion commence dans 30 minutes.</p>
         </div>

        <div style="background: #f1f5f9; padding: 24px; border-radius: 12px; margin-bottom: 24px;">
          <h2 style="color: #6366f1; margin: 0 0 8px; font-size: 18px;">${meeting.title}</h2>
          <p style="color: #475569; font-size: 14px; margin: 0 0 16px;">Organisée par <strong>${meeting.organizer?.name || 'Un membre de votre équipe'}</strong></p>
          
          <div style="background: #ffffff; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
             <p style="margin: 0; font-size: 14px; color: #1e293b;">
                <strong>Date & Heure :</strong> ${
                  meeting.startTime
                    ? new Date(meeting.startTime).toLocaleString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Non spécifiée'
                }<br>
                <strong>Plateforme :</strong> ${meeting.platform.toUpperCase()}
              </p>
          </div>

          <div style="text-align: center; margin-top: 24px;">
            <a href="${meetingLink}" style="background: #6366f1; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 14px;">
              Rejoindre la réunion
            </a>
          </div>
        </div>

        <p style="color: #64748b; font-size: 13px; text-align: center; margin: 0;">
          Cette réunion sera automatiquement enregistrée et analysée par l'IA pour vous fournir un compte-rendu détaillé.
        </p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: this.configService.get(
          'MAIL_FROM',
          '"OnsFitouri" <fitourions@gmail.com>',
        ),
        to: user.email,
        subject: `Rappel : ${meeting.title} commence dans 30 minutes`,
        html,
      });
      this.logger.log(`Meeting reminder sent to ${user.email}`);
    } catch (error) {
      this.logger.error(
        `Failed to send meeting reminder to ${user.email}: ${error.message}`,
      );
    }
  }
}
