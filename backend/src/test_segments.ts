import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Repository } from 'typeorm';
import { Recording } from './recordings/recording.entity';
import { getRepositoryToken } from '@nestjs/typeorm';

async function bootstrap() {
  console.log("Bootstrapping NestJS context...");
  const app = await NestFactory.createApplicationContext(AppModule);
  const recRepo = app.get<Repository<Recording>>(getRepositoryToken(Recording));
  
  const recId = '26ee85dd-071a-4aec-ab15-043667398992';
  const recordingWithMeeting = await recRepo.findOne({
      where: { id: recId },
      relations: ['meeting'],
  });
  
  console.log("\nrecordingWithMeeting.meeting.chatHistory:", recordingWithMeeting?.meeting?.chatHistory);
  
  let chatSegments: any[] = [];
  if (recordingWithMeeting?.meeting?.chatHistory) {
      try {
          const chatMsgs = typeof recordingWithMeeting.meeting.chatHistory === 'string' 
              ? JSON.parse(recordingWithMeeting.meeting.chatHistory) 
              : recordingWithMeeting.meeting.chatHistory;
          if (Array.isArray(chatMsgs)) {
              chatSegments = chatMsgs.map(msg => ({
                  speaker: msg.speaker || 'Inconnu',
                  start: 0,
                  end: 0,
                  text: `[MESSAGE ÉCRIT DANS LE CHAT] : ${msg.text}`
              }));
          }
      } catch(e) {
          console.error("Error parsing chat history:", e);
      }
  }
  
  console.log("chatSegments length:", chatSegments.length);
  console.log("chatSegments content:", chatSegments);
  
  await app.close();
}

bootstrap().catch(console.error);
