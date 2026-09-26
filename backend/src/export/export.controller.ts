import {
  Controller,
  Get,
  Param,
  Res,
  Req,
  UseGuards,
  Post,
  Body,
} from '@nestjs/common';
import { ExportService } from './export.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Response } from 'express';

@Controller('export')
@UseGuards(JwtAuthGuard)
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get('pdf/:meetingId')
  async exportPDF(
    @Param('meetingId') meetingId: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    try {
      const buffer = await this.exportService.generatePDF(meetingId, req.user);
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=meeting-${meetingId}.pdf`,
        'Content-Length': buffer.length,
      });
      res.end(buffer);
    } catch (error) {
      res.status(500).send(`Error generating PDF: ${error.message}`);
    }
  }

  @Get('word/:meetingId')
  async exportWord(
    @Param('meetingId') meetingId: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    try {
      const buffer = await this.exportService.generateWord(meetingId, req.user);
      res.set({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename=meeting-${meetingId}.docx`,
        'Content-Length': buffer.length,
      });
      res.end(buffer);
    } catch (error) {
      res.status(500).send('Error generating Word document');
    }
  }

  @Post('slack/:meetingId')
  async sendToSlack(
    @Param('meetingId') meetingId: string,
    @Body('channelId') channelId: string,
    @Req() req: any,
  ) {
    try {
      if (!channelId) {
        return { success: false, message: 'channelId is required' };
      }
      await this.exportService.sendToSlack(meetingId, req.user, channelId);
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }
}
