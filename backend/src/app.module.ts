import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WebhookModule } from './webhook/webhook.module';
import { MeetingsModule } from './meetings/meetings.module';
import { RecordingsModule } from './recordings/recordings.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { DepartmentsModule } from './departments/departments.module';
import { TeamsModule } from './teams/teams.module';
import { SettingsModule } from './settings/settings.module';
import { ClientsModule } from './clients/clients.module';
import { AssistantModule } from './assistant/assistant.module';
import { NotesModule } from './notes/notes.module';
import { MailerModule } from './mailer/mailer.module';
import { NotificationsModule } from './notifications/notifications.module';
import { MinioService } from './minio/minio.service';
import { TagsModule } from './tags/tags.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { ExportModule } from './export/export.module';
import { ActivityLogsModule } from './activity-logs/activity-logs.module';
import { ScoringModule } from './scoring/scoring.module';
@Module({
  imports: [
    // Config globale
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),

    // ── Rate Limiting : protection globale contre les abus
    ThrottlerModule.forRoot([
      {
        name: 'short',   // Anti-brute-force : 10 req / 10s
        ttl: 10000,
        limit: 10,
      },
      {
        name: 'medium',  // Usage normal : 100 req / 1 min
        ttl: 60000,
        limit: 100,
      },
    ]),

    // PostgreSQL
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || 'root12',
      database: process.env.DB_NAME || 'pfe_db',
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: true,
      extra: { options: '-c client_encoding=UTF8' },
    }),

    // Redis + BullMQ
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
        },
      }),
    }),

    WebhookModule,
    MeetingsModule,
    NotesModule,
    RecordingsModule,
    AuthModule,
    UsersModule,
    DepartmentsModule,
    TeamsModule,
    SettingsModule,
    ClientsModule,
    AssistantModule,
    MailerModule,
    NotificationsModule,
    TagsModule,
    IntegrationsModule,
    ExportModule,
    ActivityLogsModule,
    ScoringModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    MinioService,
    // ── Rate Limiting appliqué globalement à tous les controllers
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule { }