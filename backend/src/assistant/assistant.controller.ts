import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AssistantService } from './assistant.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @UseGuards(JwtAuthGuard)
  @Post('ask')
  async ask(
    @Req() req,
    @Body() body: { question: string; recordingId?: string },
  ) {
    return this.assistantService.ask(req.user, body.question, body.recordingId);
  }

  @Post('callback')
  async callback(
    @Body() body: { chatId: string; answer: string; sources: any },
  ) {
    return this.assistantService.handleCallback(
      body.chatId,
      body.answer,
      body.sources,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('history')
  async getHistory(@Req() req, @Query('recordingId') recordingId?: string) {
    return this.assistantService.getHistory(req.user, recordingId);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async getChat(@Param('id') id: string) {
    return this.assistantService.getChat(id);
  }
}
