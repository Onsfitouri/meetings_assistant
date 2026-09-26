import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ZoomCalendarService } from './zoom-calendar.service';
import { ZoomService } from './zoom.service';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { Repository } from 'typeorm';

describe('ZoomCalendarService', () => {
  let service: ZoomCalendarService;
  let meetingRepository: Repository<Meeting>;
  let userRepository: Repository<User>;
  let zoomService: ZoomService;

  const mockMeetingRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockUserRepository = {
    find: jest.fn(),
  };

  const mockZoomService = {
    fetchScheduledMeetings: jest.fn(),
    fetchMeetingRegistrants: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ZoomCalendarService,
        {
          provide: getRepositoryToken(Meeting),
          useValue: mockMeetingRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: ZoomService,
          useValue: mockZoomService,
        },
      ],
    }).compile();

    service = module.get<ZoomCalendarService>(ZoomCalendarService);
    meetingRepository = module.get<Repository<Meeting>>(
      getRepositoryToken(Meeting),
    );
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
    zoomService = module.get<ZoomService>(ZoomService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('syncMeetings', () => {
    it('should successfully sync and create new meetings', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'user@test.com',
        team: { id: 'team-1' },
      } as User;
      const mockZoomMeetings = [
        {
          id: 123456789,
          topic: 'Test Meeting',
          agenda: 'Test Agenda',
          start_time: '2026-06-25T12:00:00Z',
          duration: 60,
          join_url: 'https://zoom.us/j/123456789',
        },
      ];

      mockZoomService.fetchScheduledMeetings.mockResolvedValue(
        mockZoomMeetings,
      );
      mockZoomService.fetchMeetingRegistrants.mockResolvedValue([
        { email: 'participant@test.com' },
      ]);
      mockUserRepository.find.mockResolvedValue([
        { id: 'user-2', email: 'participant@test.com' },
      ]);
      mockMeetingRepository.findOne.mockResolvedValue(null);
      mockMeetingRepository.create.mockImplementation((dto) => dto);
      mockMeetingRepository.save.mockImplementation((entity) =>
        Promise.resolve(entity),
      );

      const result = await service.syncMeetings(mockUser);

      expect(result).toEqual({
        created: 1,
        updated: 0,
        totalFetched: 1,
      });

      expect(mockZoomService.fetchScheduledMeetings).toHaveBeenCalled();
      expect(mockZoomService.fetchMeetingRegistrants).toHaveBeenCalledWith(
        '123456789',
      );
      expect(mockUserRepository.find).toHaveBeenCalled();
      expect(mockMeetingRepository.create).toHaveBeenCalled();
      expect(mockMeetingRepository.save).toHaveBeenCalled();
    });

    it('should successfully sync and update existing meetings', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'user@test.com',
        team: { id: 'team-1' },
      } as User;
      const mockZoomMeetings = [
        {
          id: 123456789,
          topic: 'Updated Topic',
          agenda: 'Updated Agenda',
          start_time: '2026-06-25T12:00:00Z',
          duration: 60,
          join_url: 'https://zoom.us/j/123456789',
        },
      ];

      const existingMeeting = {
        id: 'db-meeting-1',
        title: 'Old Topic',
        zoomMeetingId: '123456789',
        participants: [],
      };

      mockZoomService.fetchScheduledMeetings.mockResolvedValue(
        mockZoomMeetings,
      );
      mockZoomService.fetchMeetingRegistrants.mockResolvedValue([]);
      mockMeetingRepository.findOne.mockResolvedValue(existingMeeting);
      mockMeetingRepository.save.mockImplementation((entity) =>
        Promise.resolve(entity),
      );

      const result = await service.syncMeetings(mockUser);

      expect(result).toEqual({
        created: 0,
        updated: 1,
        totalFetched: 1,
      });

      expect(mockZoomService.fetchScheduledMeetings).toHaveBeenCalled();
      expect(mockMeetingRepository.create).not.toHaveBeenCalled();
      expect(mockMeetingRepository.save).toHaveBeenCalled();
      expect(existingMeeting.title).toBe('Updated Topic');
    });
  });
});
