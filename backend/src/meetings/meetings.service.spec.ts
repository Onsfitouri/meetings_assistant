import { Test, TestingModule } from '@nestjs/testing';
import { MeetingsService } from './meetings.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Meeting, MeetingStatus } from './meeting.entity';
import { MailerService } from '../mailer/mailer.service';
import { RecordingsService } from '../recordings/recordings.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '../users/role.enum';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const makeUser = (overrides = {}) => ({
  id: 'user-1',
  name: 'Ons Fitouri',
  email: 'ons@meetmind.io',
  role: UserRole.EMPLOYEE,
  team: { id: 'team-1' },
  ...overrides,
});

const makeMeeting = (overrides = {}): Partial<Meeting> => ({
  id: 'meeting-1',
  title: 'Réunion Test',
  status: MeetingStatus.SCHEDULED,
  organizer: makeUser() as any,
  team: { id: 'team-1' } as any,
  participants: [],
  tags: [],
  createdAt: new Date('2026-01-01'),
  ...overrides,
});

// ─── Mock Repository ──────────────────────────────────────────────────────────

const mockMeetingRepo = {
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  findAndCount: jest.fn(),
  find: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  manager: {
    getRepository: jest.fn().mockReturnValue({
      find: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue({ affected: 0 }),
    }),
  },
};

const mockMailerService = {
  sendMeetingInvitation: jest.fn().mockResolvedValue(undefined),
};
const mockRecordingsService = { findAll: jest.fn() };
const mockUsersService = { findByEmail: jest.fn(), create: jest.fn() };
const mockNotificationsService = {
  create: jest.fn().mockResolvedValue(undefined),
};
const mockActivityLogsService = { log: jest.fn().mockResolvedValue(undefined) };

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('MeetingsService', () => {
  let service: MeetingsService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MeetingsService,
        { provide: getRepositoryToken(Meeting), useValue: mockMeetingRepo },
        { provide: MailerService, useValue: mockMailerService },
        { provide: RecordingsService, useValue: mockRecordingsService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: ActivityLogsService, useValue: mockActivityLogsService },
      ],
    }).compile();

    service = module.get<MeetingsService>(MeetingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ── create() ───────────────────────────────────────────────────────────────

  describe('create()', () => {
    it('should create and save a meeting with correct organizer and team', async () => {
      const user = makeUser();
      const savedMeeting = makeMeeting();

      mockMeetingRepo.create.mockReturnValue(savedMeeting);
      mockMeetingRepo.save.mockResolvedValue(savedMeeting);

      const result = await service.create(user as any, {
        title: 'Réunion Test',
      });

      expect(mockMeetingRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          organizer: user,
          team: user.team,
          title: 'Réunion Test',
        }),
      );
      expect(mockMeetingRepo.save).toHaveBeenCalledWith(savedMeeting);
      expect(result).toEqual(savedMeeting);
    });

    it('should default status to SCHEDULED when not provided', async () => {
      const user = makeUser();
      const meeting = makeMeeting();
      mockMeetingRepo.create.mockReturnValue(meeting);
      mockMeetingRepo.save.mockResolvedValue(meeting);

      await service.create(user as any, { title: 'Test' });

      expect(mockMeetingRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: MeetingStatus.SCHEDULED }),
      );
    });
  });

  // ── findAll() ──────────────────────────────────────────────────────────────

  describe('findAll()', () => {
    it('should return all meetings for ADMIN with pagination meta', async () => {
      const adminUser = makeUser({ role: UserRole.ADMIN });
      const meetings = [makeMeeting(), makeMeeting({ id: 'meeting-2' })];
      mockMeetingRepo.findAndCount.mockResolvedValue([meetings, 2]);

      const result = await service.findAll(adminUser as any, {
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.lastPage).toBe(1);
      expect(result.meta.hasNextPage).toBe(false);
    });

    it('should return paginated first page correctly', async () => {
      const adminUser = makeUser({ role: UserRole.ADMIN });
      // 15 réunions au total, page 1 de 10
      const meetings = Array(10).fill(makeMeeting());
      mockMeetingRepo.findAndCount.mockResolvedValue([meetings, 15]);

      const result = await service.findAll(adminUser as any, {
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(10);
      expect(result.meta.total).toBe(15);
      expect(result.meta.lastPage).toBe(2);
      expect(result.meta.hasNextPage).toBe(true);
      expect(result.meta.hasPreviousPage).toBe(false);
    });

    it('should pass correct skip/take to findAndCount', async () => {
      const adminUser = makeUser({ role: UserRole.ADMIN });
      mockMeetingRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(adminUser as any, { page: 3, limit: 5 });

      expect(mockMeetingRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 5 }),
      );
    });

    it('should filter by organizer or participants for EMPLOYEE role', async () => {
      const employee = makeUser({ role: UserRole.EMPLOYEE });
      mockMeetingRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(employee as any, { page: 1, limit: 10 });

      const callArgs = mockMeetingRepo.findAndCount.mock.calls[0][0];
      // Le where doit être un tableau (OR condition)
      expect(Array.isArray(callArgs.where)).toBe(true);
      expect(callArgs.where).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ organizer: { id: 'user-1' } }),
          expect.objectContaining({ participants: { id: 'user-1' } }),
        ]),
      );
    });
  });

  // ── findOne() ──────────────────────────────────────────────────────────────

  describe('findOne()', () => {
    it('should return the meeting when user is organizer', async () => {
      const user = makeUser();
      const meeting = makeMeeting({ organizer: user });
      mockMeetingRepo.findOne.mockResolvedValue(meeting);

      const result = await service.findOne('meeting-1', user as any);
      expect(result).toEqual(meeting);
    });

    it('should return the meeting when user is ADMIN', async () => {
      const admin = makeUser({ role: UserRole.ADMIN });
      const meeting = makeMeeting({
        organizer: makeUser({ id: 'other-user' }),
      });
      mockMeetingRepo.findOne.mockResolvedValue(meeting);

      const result = await service.findOne('meeting-1', admin as any);
      expect(result).toEqual(meeting);
    });

    it('should throw NotFoundException when meeting does not exist', async () => {
      mockMeetingRepo.findOne.mockResolvedValue(null);

      await expect(
        service.findOne('non-existent', makeUser() as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when user has no access', async () => {
      const attacker = makeUser({ id: 'attacker', team: { id: 'team-other' } });
      const meeting = makeMeeting({
        organizer: makeUser({ id: 'other-organizer' }),
        team: { id: 'team-1' },
        participants: [],
      });
      mockMeetingRepo.findOne.mockResolvedValue(meeting);

      await expect(
        service.findOne('meeting-1', attacker as any),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ── updateStatus() ─────────────────────────────────────────────────────────

  describe('updateStatus()', () => {
    it('should call repository update with the correct status', async () => {
      mockMeetingRepo.update.mockResolvedValue({ affected: 1 });

      await service.updateStatus('meeting-1', MeetingStatus.PROCESSED);

      expect(mockMeetingRepo.update).toHaveBeenCalledWith('meeting-1', {
        status: MeetingStatus.PROCESSED,
      });
    });
  });

  // ── remove() ───────────────────────────────────────────────────────────────

  describe('remove()', () => {
    it('should delete the meeting when user is organizer', async () => {
      const user = makeUser();
      const meeting = makeMeeting({ organizer: user });
      mockMeetingRepo.findOne.mockResolvedValue(meeting);
      mockMeetingRepo.delete.mockResolvedValue({ affected: 1 });

      await service.remove('meeting-1', user as any);
      expect(mockMeetingRepo.delete).toHaveBeenCalledWith('meeting-1');
    });
  });
});
