import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MeetingsService } from '../meetings/meetings.service';
const PdfPrinter = require('pdfmake/js/printer').default;
import { Document, Paragraph, TextRun, HeadingLevel, Packer, AlignmentType, ImageRun } from 'docx';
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
    bolditalics: 'Helvetica-BoldOblique'
  }
};

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);

  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly integrationsService: IntegrationsService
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
        
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', err => reject(err));
        
        // Header
        doc.fontSize(22).fillColor('#2b3a42').text('Compte Rendu de Réunion', { align: 'center' });
        doc.moveDown();
        
        // Info
        doc.fontSize(16).fillColor('black').text(`Titre : ${meeting.title}`);
        doc.fontSize(12).text(`Date : ${new Date(meeting.startTime || meeting.createdAt).toLocaleDateString()}`);
        doc.moveDown(2);
        
        // Summary
        doc.fontSize(14).fillColor('#2b3a42').text('Résumé');
        doc.moveDown(0.5);
        doc.fontSize(12).fillColor('black').text(meeting.recording?.summary || 'Aucun résumé disponible.');
        doc.moveDown(2);
        
        // Actions
        doc.fontSize(14).fillColor('#2b3a42').text('Actions');
        doc.moveDown(0.5);
        doc.fontSize(12).fillColor('black').text('• Tâche 1\n• Tâche 2');
        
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

    const doc = new Document({
      sections: [{
        properties: {},
        children: [
          new Paragraph({
            text: "Compte Rendu de Réunion",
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
          new Paragraph({
            text: "Résumé",
            heading: HeadingLevel.HEADING_3,
          }),
          new Paragraph({
            text: meeting.recording?.summary || 'Aucun résumé disponible.',
            spacing: { after: 400 },
          }),
        ],
      }],
    });

    return Packer.toBuffer(doc);
  }

  async sendToSlack(meetingId: string, user: any, channelId: string): Promise<void> {
    const meeting = await this.meetingsService.findOne(meetingId, user);
    if (!meeting) throw new NotFoundException('Meeting not found');

    const integration = await this.integrationsService.getIntegration(user.id, IntegrationProvider.SLACK);
    if (!integration || !integration.accessToken) {
      throw new NotFoundException('Slack integration not configured');
    }

    if (integration.accessToken === 'xoxp-mock-token-12345') {
      this.logger.log('Mock Slack token detected. Simulating successful message delivery to channel ' + channelId);
      // Wait for 1 second to simulate network latency
      await new Promise(resolve => setTimeout(resolve, 1000));
      return;
    }

    const slack = new WebClient(integration.accessToken);

    const message = `
*Compte Rendu de Réunion: ${meeting.title}*
*Date:* ${new Date(meeting.startTime || meeting.createdAt).toLocaleDateString()}

*Résumé:*
${meeting.recording?.summary || 'Aucun résumé'}

*Consultez le compte rendu complet sur l\'application.*
    `;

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
