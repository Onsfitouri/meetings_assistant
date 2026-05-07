import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { AssistantChat, ChatStatus } from './assistant-chat.entity';
import { User } from '../users/user.entity';

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    @InjectRepository(AssistantChat)
    private chatRepository: Repository<AssistantChat>,

    @InjectQueue('chat')
    private chatQueue: Queue,
  ) {}

  async ask(user: User, question: string, recordingId?: string): Promise<AssistantChat> {
    const chat = this.chatRepository.create({
      question,
      user,
      recordingId,
      status: ChatStatus.PENDING,
    });

    await this.chatRepository.save(chat);

    try {
      await this.chatQueue.add('ask', {
        chatId: chat.id,
        question: question,
        userId: user.id,
        recordingId: recordingId,
      });
      this.logger.log(`Chat ${chat.id} queued for processing (target: ${recordingId || 'ALL'})`);
    } catch (err) {
      this.logger.warn(`Redis unavailable – chat job not queued: ${err.message}`);
      chat.status = ChatStatus.FAILED;
      await this.chatRepository.save(chat);
    }

    return chat;
  }

  async handleCallback(chatId: string, answer: string, sources: any): Promise<void> {
    const chat = await this.chatRepository.findOne({ where: { id: chatId } });
    if (!chat) {
      this.logger.warn(`Received callback for unknown chat ID: ${chatId}`);
      return;
    }

    chat.answer = answer;
    chat.sources = sources;
    chat.status = ChatStatus.COMPLETED;

    await this.chatRepository.save(chat);
    this.logger.log(`Chat ${chatId} completed with AI answer`);
  }

  async getHistory(user: User, recordingId?: string): Promise<AssistantChat[]> {
    const where: any = { userId: user.id };
    if (recordingId) {
      where.recordingId = recordingId;
    } else {
      // Optionnel: décommenter si on veut que l'assistant général ne montre QUE les chats généraux
      // where.recordingId = IsNull();
    }

    return this.chatRepository.find({
      where,
      order: { createdAt: 'DESC' },
      take: recordingId ? 50 : 20,
    });
  }

  async getChat(id: string): Promise<AssistantChat> {
    const chat = await this.chatRepository.findOne({ where: { id } });
    if (!chat) throw new NotFoundException('Chat non trouvé');
    return chat;
  }
}
