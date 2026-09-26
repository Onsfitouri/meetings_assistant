import { Test, TestingModule } from '@nestjs/testing';
import { RecordingsService } from './recordings.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Recording, RecordingStatus } from './recording.entity';
import { TranscriptSegment } from './transcript-segment.entity';
import { getQueueToken } from '@nestjs/bull';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '../users/role.enum';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const makeUser = (overrides = {}) => ({
  id: 'user-1',
  role: UserRole.EMPLOYEE,
  team: { id: 'team-1' },
  ...overrides,
});

const makeRecording = (overrides = {}): Partial<Recording> => ({
  id: 'rec-1',
  sessionId: 'session-abc',
  minioUrl: 'http://minio:9000/recordings/rec-1.webm',
  status: RecordingStatus.UPLOADED,
  meeting: { id: 'meeting-1', team: { id: 'team-1' } } as any,
  createdAt: new Date('2026-01-01'),
  ...overrides,
});

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockRecordingRepo = {
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  findAndCount: jest.fn(),
  find: jest.fn(),
  update: jest.fn().mockResolvedValue({ affected: 1 }),
};

const mockSegmentRepo = {
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn().mockResolvedValue({ affected: 1 }),
  find: jest.fn(),
};

const mockTranscriptionQueue = { add: jest.fn().mockResolvedValue(undefined) };
const mockSummaryQueue = { add: jest.fn().mockResolvedValue(undefined) };
const mockSemanticQueue = { add: jest.fn().mockResolvedValue(undefined) };
const mockVectorizeQueue = { add: jest.fn().mockResolvedValue(undefined) };

const mockNotificationsService = {
  create: jest.fn().mockResolvedValue(undefined),
};
const mockSettingsService = {
  findAll: jest
    .fn()
    .mockResolvedValue([{ key: 'autoTranscribe', value: 'true' }]),
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('RecordingsService', () => {
  let service: RecordingsService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecordingsService,
        { provide: getRepositoryToken(Recording), useValue: mockRecordingRepo },
        {
          provide: getRepositoryToken(TranscriptSegment),
          useValue: mockSegmentRepo,
        },
        {
          provide: getQueueToken('transcription'),
          useValue: mockTranscriptionQueue,
        },
        { provide: getQueueToken('summary'), useValue: mockSummaryQueue },
        { provide: getQueueToken('semantic'), useValue: mockSemanticQueue },
        { provide: getQueueToken('vectorize'), useValue: mockVectorizeQueue },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: SettingsService, useValue: mockSettingsService },
      ],
    }).compile();

    service = module.get<RecordingsService>(RecordingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ── createFromWebhook() ────────────────────────────────────────────────────

  describe('createFromWebhook()', () => {
    it('should create and queue a transcription job when autoTranscribe is true', async () => {
      const recording = makeRecording();
      mockRecordingRepo.findOne.mockResolvedValue(null); // pas de doublon
      mockRecordingRepo.create.mockReturnValue(recording);
      mockRecordingRepo.save.mockResolvedValue(recording);
      mockSettingsService.findAll.mockResolvedValue([
        { key: 'autoTranscribe', value: 'true' },
      ]);

      await service.createFromWebhook(
        'session-abc',
        'http://minio/rec.webm',
        'rec.webm',
      );

      expect(mockRecordingRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: 'session-abc',
          status: RecordingStatus.UPLOADED,
        }),
      );
      expect(mockTranscriptionQueue.add).toHaveBeenCalledWith(
        'transcribe',
        expect.objectContaining({ sessionId: 'session-abc' }),
        expect.any(Object),
      );
    });

    it('should NOT queue transcription job when autoTranscribe is false', async () => {
      const recording = makeRecording();
      mockRecordingRepo.findOne.mockResolvedValue(null);
      mockRecordingRepo.create.mockReturnValue(recording);
      mockRecordingRepo.save.mockResolvedValue(recording);
      mockSettingsService.findAll.mockResolvedValue([
        { key: 'autoTranscribe', value: 'false' },
      ]);

      await service.createFromWebhook(
        'session-abc',
        'http://minio/rec.webm',
        'rec.webm',
      );

      expect(mockTranscriptionQueue.add).not.toHaveBeenCalled();
    });

    it('should return existing recording without duplicating it', async () => {
      const existing = makeRecording();
      mockRecordingRepo.findOne.mockResolvedValue(existing);

      const result = await service.createFromWebhook(
        'session-abc',
        'url',
        'key',
      );

      expect(result).toEqual(existing);
      expect(mockRecordingRepo.create).not.toHaveBeenCalled();
      expect(mockTranscriptionQueue.add).not.toHaveBeenCalled();
    });
  });

  // ── findAll() with pagination ──────────────────────────────────────────────

  describe('findAll()', () => {
    it('should return paginated recordings for ADMIN', async () => {
      const admin = makeUser({ role: UserRole.ADMIN });
      const recs = [makeRecording(), makeRecording({ id: 'rec-2' })];
      mockRecordingRepo.findAndCount.mockResolvedValue([recs, 2]);

      const result = await service.findAll(admin as any, {
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.hasNextPage).toBe(false);
    });

    it('should filter by team for EMPLOYEE', async () => {
      const employee = makeUser({ role: UserRole.EMPLOYEE });
      mockRecordingRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(employee as any, { page: 1, limit: 10 });

      const callArgs = mockRecordingRepo.findAndCount.mock.calls[0][0];
      expect(callArgs.where).toEqual(
        expect.objectContaining({ meeting: { team: { id: 'team-1' } } }),
      );
    });

    it('should return empty paginated result for user without team', async () => {
      const userNoTeam = makeUser({ team: undefined });

      const result = await service.findAll(userNoTeam as any, {
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
      expect(mockRecordingRepo.findAndCount).not.toHaveBeenCalled();
    });
  });

  // ── findOne() ──────────────────────────────────────────────────────────────

  describe('findOne()', () => {
    it('should return recording when user belongs to same team', async () => {
      const user = makeUser();
      const recording = makeRecording();
      mockRecordingRepo.findOne.mockResolvedValue(recording);

      const result = await service.findOne('rec-1', user as any);
      expect(result).toEqual(recording);
    });

    it('should throw NotFoundException for non-existent recording', async () => {
      mockRecordingRepo.findOne.mockResolvedValue(null);

      await expect(
        service.findOne('not-found', makeUser() as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for cross-team access', async () => {
      const outsider = makeUser({
        id: 'outsider',
        role: UserRole.EMPLOYEE,
        team: { id: 'team-other' },
      });
      const recording = makeRecording({ meeting: { team: { id: 'team-1' } } });
      mockRecordingRepo.findOne.mockResolvedValue(recording);

      await expect(service.findOne('rec-1', outsider as any)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // ── updateTranscription() ──────────────────────────────────────────────────

  describe('updateTranscription()', () => {
    it('should save transcription and queue summary job', async () => {
      const recording = makeRecording({
        status: RecordingStatus.UPLOADED,
        transcription: 'Bonjour monde',
      });
      mockRecordingRepo.findOne.mockResolvedValue(recording);
      mockRecordingRepo.save.mockResolvedValue({
        ...recording,
        transcription: 'Bonjour monde',
        status: RecordingStatus.TRANSCRIBED,
      });

      await service.updateTranscription(
        'rec-1',
        'Bonjour monde',
        ['speaker_1'],
        [],
      );

      expect(mockRecordingRepo.update).toHaveBeenCalledWith(
        'rec-1',
        expect.objectContaining({
          transcription: 'Bonjour monde',
          status: RecordingStatus.TRANSCRIBED,
        }),
      );
      expect(mockSummaryQueue.add).toHaveBeenCalled();
    });
  });

  describe('renameSpeaker()', () => {
    it('should update the diarization labels used by meeting statistics', async () => {
      const diarization = [
        { speaker: 'speaker_1', start: 0, end: 5, text: 'Bonjour' },
        { speaker: 'speaker_2', start: 5, end: 8, text: 'Salut' },
      ];
      const recording = makeRecording({
        diarization: JSON.stringify(diarization),
      });
      const segments = [
        { speaker: 'Nadia', startTime: 0, endTime: 5, text: 'Bonjour' },
        { speaker: 'speaker_2', startTime: 5, endTime: 8, text: 'Salut' },
      ];
      mockRecordingRepo.findOne.mockResolvedValue(recording);
      mockSegmentRepo.find.mockResolvedValue(segments);
      jest
        .spyOn(service as any, 'queueAIPipeline')
        .mockResolvedValue(undefined);

      await service.renameSpeaker(
        'rec-1',
        'speaker_1',
        'Nadia',
        makeUser() as any,
      );

      expect(mockRecordingRepo.update).toHaveBeenCalledWith(
        'rec-1',
        expect.objectContaining({
          diarization: JSON.stringify([
            { speaker: 'Nadia', start: 0, end: 5, text: 'Bonjour' },
            { speaker: 'speaker_2', start: 5, end: 8, text: 'Salut' },
          ]),
          speakers: JSON.stringify(['Nadia', 'speaker_2']),
        }),
      );
    });
  });
});
