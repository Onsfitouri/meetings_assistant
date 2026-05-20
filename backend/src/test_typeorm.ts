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
  const rec = await recRepo.findOne({
    where: { id: recId },
    relations: ['meeting']
  });
  
  console.log("\n--- TypeORM Result ---");
  console.log("Recording ID:", rec?.id);
  console.log("Meeting Title:", rec?.meeting?.title);
  console.log("Chat History Type:", typeof rec?.meeting?.chatHistory);
  console.log("Chat History Value:", rec?.meeting?.chatHistory);
  
  await app.close();
}

bootstrap().catch(console.error);
