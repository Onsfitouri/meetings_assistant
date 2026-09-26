import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  UnauthorizedException,
} from '@nestjs/common';
import request from 'supertest';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { ThrottlerModule } from '@nestjs/throttler';

// ─── Mock du AuthService ──────────────────────────────────────────────────────

const mockAuthService = {
  login: jest.fn(),
  register: jest.fn(),
  changePassword: jest.fn(),
};

// ─── Tests d'intégration HTTP ─────────────────────────────────────────────────

describe('Auth Endpoints (Integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }])],
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context) => {
          const req = context.switchToHttp().getRequest();
          if (!req.headers.authorization) {
            throw new UnauthorizedException('No token provided');
          }
          req.user = { id: 'u1', email: 'ons@meetmind.io', role: 'employee' };
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── POST /auth/login ────────────────────────────────────────────────────────

  describe('POST /auth/login', () => {
    it('should return 201 with access_token on valid credentials', async () => {
      mockAuthService.login.mockResolvedValue({
        access_token: 'eyJhbGciOiJIUzI1NiJ9.mock',
        user: {
          id: 'u1',
          name: 'Ons',
          email: 'ons@meetmind.io',
          role: 'employee',
        },
      });

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ons@meetmind.io', password: 'SecurePass123!' })
        .expect(201);

      expect(response.body).toHaveProperty('access_token');
      expect(response.body.user.email).toBe('ons@meetmind.io');
      expect(mockAuthService.login).toHaveBeenCalledWith(
        'ons@meetmind.io',
        'SecurePass123!',
        expect.any(String), // IP
        expect.any(String), // User-Agent
      );
    });

    it('should return 401 when AuthService throws UnauthorizedException', async () => {
      const { UnauthorizedException } = await import('@nestjs/common');
      mockAuthService.login.mockRejectedValue(
        new UnauthorizedException('Invalid credentials'),
      );

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'bad@email.com', password: 'wrongpass' })
        .expect(401);
    });

    it('should return 429 when IP is brute-force blocked', async () => {
      const { HttpException, HttpStatus } = await import('@nestjs/common');
      mockAuthService.login.mockRejectedValue(
        new HttpException(
          { message: 'Trop de tentatives', blocked: true },
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ons@meetmind.io', password: 'anyPass' })
        .expect(429);

      expect(response.body.message).toBe('Trop de tentatives');
    });
  });

  // ── POST /auth/register ─────────────────────────────────────────────────────

  describe('POST /auth/register', () => {
    it('should return 201 with token on successful registration', async () => {
      mockAuthService.register.mockResolvedValue({
        access_token: 'eyJhbGciOiJIUzI1NiJ9.mock',
        user: {
          id: 'u2',
          name: 'Test User',
          email: 'new@meetmind.io',
          role: 'employee',
        },
      });

      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Test User',
          email: 'new@meetmind.io',
          password: 'Passw0rd!',
        })
        .expect(201);

      expect(response.body).toHaveProperty('access_token');
    });

    it('should return 409 when email is already in use', async () => {
      const { ConflictException } = await import('@nestjs/common');
      mockAuthService.register.mockRejectedValue(
        new ConflictException('Email already exists'),
      );

      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Test',
          email: 'existing@meetmind.io',
          password: 'Passw0rd!',
        })
        .expect(409);
    });
  });

  // ── GET /auth/me ────────────────────────────────────────────────────────────

  describe('GET /auth/me', () => {
    it('should return 401 when no Bearer token is provided', async () => {
      await request(app.getHttpServer()).get('/auth/me').expect(401);
    });
  });
});
