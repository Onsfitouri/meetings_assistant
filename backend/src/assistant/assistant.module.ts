import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { AssistantChat } from './assistant-chat.entity';
import { RecordingsModule } from '../recordings/recordings.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AssistantChat]),
    BullModule.registerQueue({ name: 'chat' }),
    RecordingsModule,
  ],
  controllers: [AssistantController],
  providers: [AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
