import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { RecordingsService } from './recordings/recordings.service';
import { Repository } from 'typeorm';
import { User } from './users/user.entity';
import { getRepositoryToken } from '@nestjs/typeorm';

import { UserRole } from './users/role.enum';

async function bootstrap() {
  console.log("Bootstrapping NestJS context...");
  const app = await NestFactory.createApplicationContext(AppModule);
  const recordingsService = app.get<RecordingsService>(RecordingsService);
  const userRepo = app.get<Repository<User>>(getRepositoryToken(User));
  
  // Find an admin user
  const admin = await userRepo.findOne({ where: { role: UserRole.ADMIN } });
  if (!admin) {
      console.error("No admin user found in database!");
      await app.close();
      return;
  }
  
  const recId = '26ee85dd-071a-4aec-ab15-043667398992';
  console.log(`Calling regenerateAnalysis for recording ${recId} with user ${admin.email}...`);
  
  try {
      await recordingsService.regenerateAnalysis(recId, admin);
      console.log("SUCCESS: regenerateAnalysis called successfully!");
  } catch (err) {
      console.error("FAILED to call regenerateAnalysis:", err);
  }
  
  await app.close();
}

bootstrap().catch(console.error);
