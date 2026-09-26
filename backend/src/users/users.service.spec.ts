import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from './user.entity';
import { MailerService } from '../mailer/mailer.service';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole } from './role.enum';
import * as bcrypt from 'bcryptjs';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockUser = (): Partial<User> => ({
  id: 'user-uuid-1',
  name: 'Ons Fitouri',
  email: 'ons@meetmind.io',
  password: '$2b$10$hashedpassword',
  role: UserRole.EMPLOYEE,
  isActive: true,
  setupToken: null,
  setupTokenExpires: null,
  createdAt: new Date('2026-01-01'),
});

const mockUserRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
  findAndCount: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
  update: jest.fn(),
};

const mockMailerService = {
  sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
};

const mockActivityLogsService = {
  log: jest.fn().mockResolvedValue(undefined),
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: MailerService, useValue: mockMailerService },
        { provide: ActivityLogsService, useValue: mockActivityLogsService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ── create() ───────────────────────────────────────────────────────────────

  describe('create()', () => {
    it('should create and return a user with hashed password', async () => {
      const savedUser = mockUser();
      mockUserRepo.findOne.mockResolvedValue(null); // pas de doublon
      mockUserRepo.create.mockReturnValue(savedUser);
      mockUserRepo.save.mockResolvedValue(savedUser);

      const result = await service.create({
        name: 'Ons Fitouri',
        email: 'ons@meetmind.io',
        password: 'plainPassword123',
        role: UserRole.EMPLOYEE,
      });

      expect(mockUserRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Ons Fitouri',
          email: 'ons@meetmind.io',
        }),
      );
      expect(result).toEqual(savedUser);
    });

    it('should throw ConflictException if email already exists', async () => {
      mockUserRepo.findOne.mockResolvedValue(mockUser()); // doublon trouvé

      await expect(
        service.create({
          name: 'Test',
          email: 'ons@meetmind.io',
          password: 'pass',
        }),
      ).rejects.toThrow(ConflictException);

      expect(mockUserRepo.create).not.toHaveBeenCalled();
    });

    it('should send invitation email after creation', async () => {
      const savedUser = mockUser();
      mockUserRepo.findOne.mockResolvedValue(null);
      mockUserRepo.create.mockReturnValue(savedUser);
      mockUserRepo.save.mockResolvedValue(savedUser);

      await service.create({
        name: 'New',
        email: 'new@meetmind.io',
        password: 'p',
      });

      // L'email est envoyé en arrière-plan, on vérifie juste qu'il est appelé
      expect(mockMailerService.sendInvitationEmail).toHaveBeenCalled();
    });
  });

  // ── findById() ─────────────────────────────────────────────────────────────

  describe('findById()', () => {
    it('should return user when found', async () => {
      const user = mockUser();
      mockUserRepo.findOne.mockResolvedValue(user);

      const result = await service.findById('user-uuid-1');
      expect(result).toEqual(user);
    });

    it('should throw NotFoundException when user is not found', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.findById('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ── findByEmail() ──────────────────────────────────────────────────────────

  describe('findByEmail()', () => {
    it('should return user when email matches', async () => {
      const user = mockUser();
      mockUserRepo.findOne.mockResolvedValue(user);

      const result = await service.findByEmail('ons@meetmind.io');
      expect(result).toEqual(user);
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { email: 'ons@meetmind.io' },
      });
    });

    it('should return null when email is not found', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      const result = await service.findByEmail('unknown@email.com');
      expect(result).toBeNull();
    });
  });

  // ── findAll() with pagination ──────────────────────────────────────────────

  describe('findAll()', () => {
    it('should return paginated users with correct meta', async () => {
      const users = [mockUser(), mockUser()];
      mockUserRepo.findAndCount.mockResolvedValue([users, 2]);

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
    });

    it('should use default page=1 and limit=10 when no pagination provided', async () => {
      mockUserRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll();

      expect(mockUserRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 10 }),
      );
    });
  });

  // ── validatePassword() ─────────────────────────────────────────────────────

  describe('validatePassword()', () => {
    it('should return true for correct password', async () => {
      const hashed = await bcrypt.hash('mySecurePass', 10);
      const user = { ...mockUser(), password: hashed } as User;

      const result = await service.validatePassword(user, 'mySecurePass');
      expect(result).toBe(true);
    });

    it('should return false for wrong password', async () => {
      const hashed = await bcrypt.hash('mySecurePass', 10);
      const user = { ...mockUser(), password: hashed } as User;

      const result = await service.validatePassword(user, 'wrongPass');
      expect(result).toBe(false);
    });
  });

  // ── toggleActive() ─────────────────────────────────────────────────────────

  describe('toggleActive()', () => {
    it('should toggle isActive from true to false', async () => {
      const user = { ...mockUser(), isActive: true } as User;
      mockUserRepo.findOne.mockResolvedValue(user);
      mockUserRepo.save.mockImplementation((u) => Promise.resolve(u));

      const result = await service.toggleActive('user-uuid-1');
      expect(result.isActive).toBe(false);
    });

    it('should toggle isActive from false to true', async () => {
      const user = { ...mockUser(), isActive: false } as User;
      mockUserRepo.findOne.mockResolvedValue(user);
      mockUserRepo.save.mockImplementation((u) => Promise.resolve(u));

      const result = await service.toggleActive('user-uuid-1');
      expect(result.isActive).toBe(true);
    });
  });

  // ── remove() ───────────────────────────────────────────────────────────────

  describe('remove()', () => {
    it('should remove user from repository', async () => {
      const user = mockUser() as User;
      mockUserRepo.findOne.mockResolvedValue(user);
      mockUserRepo.remove.mockResolvedValue(user);

      await service.remove('user-uuid-1');

      expect(mockUserRepo.remove).toHaveBeenCalledWith(user);
    });
  });

  // ── verifySetupToken() ─────────────────────────────────────────────────────

  describe('verifySetupToken()', () => {
    it('should return user when token is valid and not expired', async () => {
      const user = {
        ...mockUser(),
        setupToken: 'valid-token',
        setupTokenExpires: new Date(Date.now() + 3600000), // expire dans 1h
      } as User;
      mockUserRepo.findOne.mockResolvedValue(user);

      const result = await service.verifySetupToken('valid-token');
      expect(result).toEqual(user);
    });

    it('should throw NotFoundException when token does not exist', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.verifySetupToken('bad-token')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ConflictException when token is expired', async () => {
      const { ConflictException } = await import('@nestjs/common');
      const user = {
        ...mockUser(),
        setupToken: 'expired-token',
        setupTokenExpires: new Date(Date.now() - 1000), // expiré il y a 1s
      } as User;
      mockUserRepo.findOne.mockResolvedValue(user);

      await expect(service.verifySetupToken('expired-token')).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
