import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MeetingsService } from '../meetings/meetings.service';
import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  Packer,
  AlignmentType,
  ImageRun,
} from 'docx';
import { Readable } from 'stream';
import { WebClient } from '@slack/web-api';
import { IntegrationsService } from '../integrations/integrations.service';
import { IntegrationProvider } from '../integrations/integration.entity';

// Define fonts for pdfmake
const fonts = {
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
};

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);

  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly integrationsService: IntegrationsService,
  ) {}

  async generatePDF(meetingId: string, user: any): Promise<Buffer> {
    const meeting = await this.meetingsService.findOne(meetingId, user);
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }

    return new Promise((resolve, reject) => {
      try {
        const PDFDocument = require('pdfkit');
        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', (err) => reject(err));

        // Parse summary if it's JSON
        let parsedSummary: any = null;
        try {
          if (meeting.recording?.summary) {
            parsedSummary = JSON.parse(meeting.recording.summary);
          }
        } catch (e) {}

        const brandColor = '#FFD166';
        const darkColor = '#111111';

        // Header
        doc
          .fontSize(22)
          .fillColor(darkColor)
          .text('Compte Rendu de Réunion', { align: 'center' });
        doc.moveDown();

        // Info
        doc.fontSize(16).fillColor(brandColor).text(`Titre : ${meeting.title}`);
        doc
          .fontSize(12)
          .fillColor(darkColor)
          .text(
            `Date : ${new Date(meeting.startTime || meeting.createdAt).toLocaleDateString()}`,
          );
        doc.moveDown(2);

        if (parsedSummary) {
          // Résumé
          if (parsedSummary.summary) {
            doc.fontSize(14).fillColor(brandColor).text('Résumé');
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor(darkColor).text(parsedSummary.summary);
            doc.moveDown(1.5);
          }

          // Points clés
          if (parsedSummary.key_points && parsedSummary.key_points.length > 0) {
            doc.fontSize(14).fillColor(brandColor).text('Points Clés');
            doc.moveDown(0.5);
            parsedSummary.key_points.forEach((kp: string) => {
              doc.fontSize(12).fillColor(darkColor).text(`• ${kp}`);
            });
            doc.moveDown(1.5);
          }

          // Décisions
          if (parsedSummary.decisions && parsedSummary.decisions.length > 0) {
            doc.fontSize(14).fillColor(brandColor).text('Décisions');
            doc.moveDown(0.5);
            parsedSummary.decisions.forEach((dec: string) => {
              doc.fontSize(12).fillColor(darkColor).text(`• ${dec}`);
            });
            doc.moveDown(1.5);
          }

          // Actions
          if (
            parsedSummary.action_items &&
            parsedSummary.action_items.length > 0
          ) {
            doc.fontSize(14).fillColor(brandColor).text('Actions');
            doc.moveDown(0.5);
            parsedSummary.action_items.forEach((item: any) => {
              doc
                .fontSize(12)
                .fillColor(darkColor)
                .text(
                  `• [${item.assignee}] ${item.task} (Délai: ${item.deadline})`,
                );
            });
            doc.moveDown(1.5);
          }
        } else {
          // Fallback if not JSON
          doc.fontSize(14).fillColor(brandColor).text('Résumé');
          doc.moveDown(0.5);
          doc
            .fontSize(12)
            .fillColor(darkColor)
            .text(meeting.recording?.summary || 'Aucun résumé disponible.');
          doc.moveDown(2);
        }

        doc.end();
      } catch (e) {
        this.logger.error('Error generating PDF', e);
        reject(e);
      }
    });
  }

  async generateWord(meetingId: string, user: any): Promise<Buffer> {
    const meeting = await this.meetingsService.findOne(meetingId, user);
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }

    let parsedSummary: any = null;
    try {
      if (meeting.recording?.summary) {
        parsedSummary = JSON.parse(meeting.recording.summary);
      }
    } catch (e) {}

    const children: any[] = [
      new Paragraph({
        text: 'Compte Rendu de Réunion',
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
      }),
      new Paragraph({
        text: `Titre : ${meeting.title}`,
        heading: HeadingLevel.HEADING_2,
      }),
      new Paragraph({
        text: `Date : ${new Date(meeting.startTime || meeting.createdAt).toLocaleDateString()}`,
        spacing: { after: 400 },
      }),
    ];

    if (parsedSummary) {
      if (parsedSummary.summary) {
        children.push(
          new Paragraph({ text: 'Résumé', heading: HeadingLevel.HEADING_3 }),
        );
        children.push(
          new Paragraph({
            text: parsedSummary.summary,
            spacing: { after: 200 },
          }),
        );
      }
      if (parsedSummary.key_points && parsedSummary.key_points.length > 0) {
        children.push(
          new Paragraph({
            text: 'Points Clés',
            heading: HeadingLevel.HEADING_3,
          }),
        );
        parsedSummary.key_points.forEach((kp: string) => {
          children.push(new Paragraph({ text: `• ${kp}` }));
        });
        children.push(new Paragraph({ text: '', spacing: { after: 200 } })); // Spacer
      }
      if (parsedSummary.decisions && parsedSummary.decisions.length > 0) {
        children.push(
          new Paragraph({ text: 'Décisions', heading: HeadingLevel.HEADING_3 }),
        );
        parsedSummary.decisions.forEach((dec: string) => {
          children.push(new Paragraph({ text: `• ${dec}` }));
        });
        children.push(new Paragraph({ text: '', spacing: { after: 200 } }));
      }
      if (parsedSummary.action_items && parsedSummary.action_items.length > 0) {
        children.push(
          new Paragraph({ text: 'Actions', heading: HeadingLevel.HEADING_3 }),
        );
        parsedSummary.action_items.forEach((item: any) => {
          children.push(
            new Paragraph({
              text: `• [${item.assignee}] ${item.task} (Délai: ${item.deadline})`,
            }),
          );
        });
      }
    } else {
      children.push(
        new Paragraph({ text: 'Résumé', heading: HeadingLevel.HEADING_3 }),
      );
      children.push(
        new Paragraph({
          text: meeting.recording?.summary || 'Aucun résumé disponible.',
        }),
      );
    }

    const doc = new Document({
      sections: [
        {
          properties: {},
          children: children,
        },
      ],
    });

    return Packer.toBuffer(doc);
  }

  async sendToSlack(
    meetingId: string,
    user: any,
    channelId: string,
  ): Promise<void> {
    const meeting = await this.meetingsService.findOne(meetingId, user);
    if (!meeting) throw new NotFoundException('Meeting not found');

    const integration = await this.integrationsService.getIntegration(
      user.id,
      IntegrationProvider.SLACK,
    );
    if (!integration || !integration.accessToken) {
      throw new NotFoundException('Slack integration not configured');
    }

    const slack = new WebClient(integration.accessToken);

    let parsedSummary: any = null;
    try {
      if (meeting.recording?.summary) {
        parsedSummary = JSON.parse(meeting.recording.summary);
      }
    } catch (e) {}

    let message = `*Compte Rendu de Réunion: ${meeting.title}*\n*Date:* ${new Date(meeting.startTime || meeting.createdAt).toLocaleDateString()}\n\n`;

    if (parsedSummary) {
      if (parsedSummary.summary) {
        message += `*Résumé:*\n${parsedSummary.summary}\n\n`;
      }
      if (parsedSummary.action_items && parsedSummary.action_items.length > 0) {
        message += `*Actions:*\n`;
        parsedSummary.action_items.forEach((item: any) => {
          message += `• [${item.assignee}] ${item.task} (Délai: ${item.deadline})\n`;
        });
        message += `\n`;
      }
    } else {
      message += `*Résumé:*\n${meeting.recording?.summary || 'Aucun résumé'}\n\n`;
    }

    message += `*Consultez le compte rendu complet sur l'application.*`;

    try {
      await slack.chat.postMessage({
        channel: channelId,
        text: message,
      });
    } catch (error) {
      this.logger.error('Failed to send message to Slack', error);
      throw new Error('Failed to send to Slack');
    }
  }
}
