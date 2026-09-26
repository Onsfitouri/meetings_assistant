import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { newDb, DataType } from 'pg-mem';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { User } from '../src/users/user.entity';
import { Meeting } from '../src/meetings/meeting.entity';
import { Recording } from '../src/recordings/recording.entity';
import { TranscriptSegment } from '../src/recordings/transcript-segment.entity';
import { Tag } from '../src/tags/tag.entity';
import { Department } from '../src/departments/department.entity';
import { Team } from '../src/teams/team.entity';
import { Client } from '../src/clients/client.entity';
import { ActivityLog } from '../src/activity-logs/activity-log.entity';
import { AuthModule } from '../src/auth/auth.module';
import { GoogleStrategy } from '../src/auth/google.strategy';
import { MeetingsModule } from '../src/meetings/meetings.module';
import { UsersModule } from '../src/users/users.module';
import { ActivityLogsModule } from '../src/activity-logs/activity-logs.module';
import { ActivityLogsService } from '../src/activity-logs/activity-logs.service';
import { MailerService } from '../src/mailer/mailer.service';
import { RecordingsService } from '../src/recordings/recordings.service';
import { ConfigModule } from '@nestjs/config';

// ─── Mocks pour les services externes (Email, MinIO, Bull queues) ─────────────

const mockMailerService = {
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
  sendMeetingInvitation: jest.fn().mockResolvedValue(undefined),
};

const mockRecordingsService = {
  findAll: jest.fn().mockResolvedValue({ data: [], meta: { total: 0 } }),
  findOne: jest.fn(),
};

const mockActivityLogsService = {
  log: jest.fn().mockResolvedValue(undefined),
};

describe('Meetings & Auth API (pg-mem In-Memory Database Integration)', () => {
  let app: INestApplication;
  let userToken: string;
  const userEmail = 'pfe_user@meetmind.io';
  const userPassword = 'SecurePassword123!';

  beforeAll(async () => {
    // 1. Initialiser pg-mem et créer un DataSource TypeORM 0.3
    const db = newDb({ autoCreateForeignKeyIndices: true });

    db.public.registerFunction({
      name: 'uuid_generate_v4',
      returns: DataType.uuid,
      implementation: () => randomUUID(),
    });

    db.public.registerFunction({
      name: 'current_database',
      args: [],
      returns: DataType.text,
      implementation: () => 'pfe_test_db',
    });

    db.public.registerFunction({
      name: 'version',
      args: [],
      returns: DataType.text,
      implementation: () => 'PostgreSQL 15.0 (pg-mem)',
    });

    const dataSource: DataSource = await db.adapters.createTypeormDataSource({
      type: 'postgres',
      entities: [
        User,
        Meeting,
        Recording,
        TranscriptSegment,
        Tag,
        Department,
        Team,
        Client,
        ActivityLog,
      ],
      synchronize: true,
    });
    await dataSource.initialize();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        TypeOrmModule.forRoot(),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
        AuthModule,
        UsersModule,
        MeetingsModule,
        ActivityLogsModule,
      ],
    })
      .overrideProvider(DataSource)
      .useValue(dataSource)
      .overrideProvider(GoogleStrategy)
      .useValue({ validate: jest.fn() })   // ← mock : pas de vraies clés OAuth en CI
      .overrideProvider(MailerService)
      .useValue(mockMailerService)
      .overrideProvider(RecordingsService)
      .useValue(mockRecordingsService)
      .overrideProvider(ActivityLogsService)
      .useValue(mockActivityLogsService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  // ── 1. Register user in real in-memory Postgres DB ────────────────────────

  it('1. POST /auth/register - should create user in pg-mem database', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'PFE Tester',
        email: userEmail,
        password: userPassword,
      })
      .expect(201);

    expect(response.body).toHaveProperty('access_token');
    expect(response.body.user).toHaveProperty('id');
    expect(response.body.user.email).toBe(userEmail);
  });

  // ── 2. Login user against real DB bcrypt hash ─────────────────────────────

  it('2. POST /auth/login - should authenticate user from pg-mem database', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: userEmail,
        password: userPassword,
      })
      .expect(201);

    expect(response.body).toHaveProperty('access_token');
    userToken = response.body.access_token;
  });

  // ── 3. Create meeting in real DB ──────────────────────────────────────────

  it('3. POST /meetings - should create a meeting in pg-mem database', async () => {
    const response = await request(app.getHttpServer())
      .post('/meetings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Réunion PFE Présentation',
        description: "Test d'intégration backend",
      })
      .expect(201);

    expect(response.body).toHaveProperty('id');
    expect(response.body.title).toBe('Réunion PFE Présentation');
  });

  // ── 4. Retrieve paginated meetings from real DB ────────────────────────────

  it('4. GET /meetings - should return paginated meetings list from pg-mem database', async () => {
    const response = await request(app.getHttpServer())
      .get('/meetings?page=1&limit=10')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('data');
    expect(response.body).toHaveProperty('meta');
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    expect(response.body.data[0].title).toBe('Réunion PFE Présentation');
    expect(response.body.meta.total).toBe(1);
    expect(response.body.meta.page).toBe(1);
  });

  // ── 5. Access control check ────────────────────────────────────────────────

  it('5. GET /meetings - should return 401 Unauthorized without JWT Bearer', async () => {
    await request(app.getHttpServer()).get('/meetings').expect(401);
  });
});
