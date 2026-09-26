import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SettingsService } from './settings.service';
import { Setting } from './settings.entity';
import { Recording } from '../recordings/recording.entity';
import { AiScore } from '../scoring/ai-score.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';

describe('SettingsService', () => {
  let service: SettingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        {
          provide: getRepositoryToken(Setting),
          useValue: { find: jest.fn(), findOne: jest.fn(), save: jest.fn() },
        },
        {
          provide: getRepositoryToken(Recording),
          useValue: { find: jest.fn() },
        },
        { provide: getRepositoryToken(AiScore), useValue: { find: jest.fn() } },
        { provide: getRepositoryToken(Meeting), useValue: { find: jest.fn() } },
        { provide: getRepositoryToken(User), useValue: { find: jest.fn() } },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
