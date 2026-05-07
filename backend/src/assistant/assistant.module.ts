import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { AssistantChat } from './assistant-chat.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AssistantChat]),
    BullModule.registerQueue({ name: 'chat' }),
  ],
  controllers: [AssistantController],
  providers: [AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
