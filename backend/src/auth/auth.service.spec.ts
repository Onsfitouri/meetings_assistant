import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { BruteForceService } from './brute-force.service';
import { UnauthorizedException, HttpException, BadRequestException } from '@nestjs/common';
import { UserRole } from '../users/role.enum';

// Mock bcrypt pour éviter le vrai hachage CPU-intensif (qui cause des timeouts en CI)
jest.mock('bcryptjs', () => ({
  hash: jest.fn().mockResolvedValue('$2b$10$mockedHashedPassword'),
  compare: jest.fn(),
}));
import * as bcrypt from 'bcryptjs';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockUser = {
  id: 'user-uuid-1',
  name: 'Ons Fitouri',
  email: 'ons@meetmind.io',
  password: '$2b$10$hashedpassword',
  role: UserRole.EMPLOYEE,
  department: null,
};

const mockUsersService = {
  create: jest.fn(),
  findByEmail: jest.fn(),
  findByGoogleId: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
  validatePassword: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('mock.jwt.token'),
};

const mockActivityLogsService = {
  log: jest.fn().mockResolvedValue(undefined),
};

const mockBruteForceService = {
  check: jest.fn(),
  recordFailure: jest.fn(),
  reset: jest.fn().mockResolvedValue(undefined),
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ActivityLogsService, useValue: mockActivityLogsService },
        { provide: BruteForceService, useValue: mockBruteForceService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ── generateToken ──────────────────────────────────────────────────────────

  describe('generateToken()', () => {
    it('should return an access_token and user payload', () => {
      const result = service.generateToken(mockUser);

      expect(mockJwtService.sign).toHaveBeenCalledWith({
        sub: mockUser.id,
        email: mockUser.email,
        role: mockUser.role,
      });
      expect(result).toEqual({
        access_token: 'mock.jwt.token',
        user: {
          id: mockUser.id,
          name: mockUser.name,
          email: mockUser.email,
          role: mockUser.role,
          department: null,
        },
      });
    });
  });

  // ── register ───────────────────────────────────────────────────────────────

  describe('register()', () => {
    it('should create a user and return a token when password is complex', async () => {
      mockUsersService.create.mockResolvedValue(mockUser);

      const result = await service.register({
        name: 'Ons Fitouri',
        email: 'ons@meetmind.io',
        password: 'SecurePass123!',
      });

      expect(mockUsersService.create).toHaveBeenCalledWith({
        name: 'Ons Fitouri',
        email: 'ons@meetmind.io',
        password: 'SecurePass123!',
      });
      expect(result.access_token).toBe('mock.jwt.token');
    });

    it('should throw BadRequestException when password is not complex enough', async () => {
      await expect(
        service.register({
          name: 'Ons Fitouri',
          email: 'ons@meetmind.io',
          password: 'weak',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockUsersService.create).not.toHaveBeenCalled();
    });
  });

  // ── login ──────────────────────────────────────────────────────────────────

  describe('login()', () => {
    beforeEach(() => {
      // Par défaut : IP non bloquée
      mockBruteForceService.check.mockResolvedValue({ blocked: false });
    });

    it('should return a token on valid credentials', async () => {
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.validatePassword.mockResolvedValue(true);
      mockBruteForceService.reset.mockResolvedValue(undefined);

      const result = await service.login(
        'ons@meetmind.io',
        'correctPass',
        '127.0.0.1',
      );

      expect(mockBruteForceService.check).toHaveBeenCalledWith('127.0.0.1');
      expect(mockUsersService.findByEmail).toHaveBeenCalledWith(
        'ons@meetmind.io',
      );
      expect(mockUsersService.validatePassword).toHaveBeenCalledWith(
        mockUser,
        'correctPass',
      );
      expect(mockBruteForceService.reset).toHaveBeenCalledWith('127.0.0.1');
      expect(result.access_token).toBe('mock.jwt.token');
    });

    it('should throw UnauthorizedException when user is not found', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      mockBruteForceService.recordFailure.mockResolvedValue({
        blocked: false,
        attemptsLeft: 4,
      });

      await expect(
        service.login('unknown@email.com', 'pass', '127.0.0.1'),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockBruteForceService.recordFailure).toHaveBeenCalledWith(
        '127.0.0.1',
      );
    });

    it('should throw UnauthorizedException when password is wrong', async () => {
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.validatePassword.mockResolvedValue(false);
      mockBruteForceService.recordFailure.mockResolvedValue({
        blocked: false,
        attemptsLeft: 3,
      });

      await expect(
        service.login('ons@meetmind.io', 'wrongPass', '127.0.0.1'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw 429 HttpException when IP is blocked (brute-force)', async () => {
      mockBruteForceService.check.mockResolvedValue({
        blocked: true,
        retryAfterSeconds: 900,
      });

      await expect(
        service.login('ons@meetmind.io', 'anyPass', '192.168.1.1'),
      ).rejects.toThrow(HttpException);

      // Vérifie qu'on ne continue pas à chercher l'utilisateur
      expect(mockUsersService.findByEmail).not.toHaveBeenCalled();
    });

    it('should NOT call reset when login fails', async () => {
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.validatePassword.mockResolvedValue(false);
      mockBruteForceService.recordFailure.mockResolvedValue({
        blocked: false,
        attemptsLeft: 2,
      });

      await expect(
        service.login('ons@meetmind.io', 'bad', '127.0.0.1'),
      ).rejects.toThrow();

      expect(mockBruteForceService.reset).not.toHaveBeenCalled();
    });
  });

  // ── changePassword ─────────────────────────────────────────────────────────

  describe('changePassword()', () => {
    it('should hash and update the password when old password is correct', async () => {
      mockUsersService.findById.mockResolvedValue(mockUser);
      mockUsersService.validatePassword.mockResolvedValue(true);
      mockUsersService.update.mockResolvedValue(undefined);

      const result = await service.changePassword(
        'user-uuid-1',
        'oldPass',
        'newPass123!',
      );

      expect(mockUsersService.validatePassword).toHaveBeenCalledWith(
        mockUser,
        'oldPass',
      );
      // Vérifier que bcrypt.hash a bien été appelé avec le bon mot de passe
      expect(bcrypt.hash).toHaveBeenCalledWith('newPass123!', 10);
      // Le mot de passe sauvegardé ne doit pas être en clair
      const updateCall = mockUsersService.update.mock.calls[0];
      expect(updateCall[0]).toBe('user-uuid-1');
      expect(updateCall[1].password).not.toBe('newPass123!');
      expect(updateCall[1].password).toBe('$2b$10$mockedHashedPassword');
      expect(result).toEqual({ message: 'Password changed successfully' });
    });

    it('should throw UnauthorizedException when old password is incorrect', async () => {
      mockUsersService.findById.mockResolvedValue(mockUser);
      mockUsersService.validatePassword.mockResolvedValue(false);

      await expect(
        service.changePassword('user-uuid-1', 'wrongOld', 'NewPass123!'),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockUsersService.update).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when new password does not meet complexity', async () => {
      await expect(
        service.changePassword('user-uuid-1', 'oldPass', 'simple'),
      ).rejects.toThrow(BadRequestException);

      expect(mockUsersService.findById).not.toHaveBeenCalled();
    });
  });
});
