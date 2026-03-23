import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WebhookModule } from './webhook/webhook.module';
import { MeetingsModule } from './meetings/meetings.module';
import { RecordingsModule } from './recordings/recordings.module';

@Module({
  imports: [
    // Config globale
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // PostgreSQL
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      username: 'postgres',
      password: 'root12',
      database: 'pfe_db',
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: true,
    }),

    // Redis + BullMQ
    BullModule.forRoot({
      redis: {
        host: '172.22.113.200',
        port: 6379,
      },
    }),

    WebhookModule,
    MeetingsModule,
    RecordingsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }