import { Test, TestingModule } from '@nestjs/testing';
import { RecordingsController } from './recordings.controller';
import { RecordingsService } from './recordings.service';
import { MinioService } from '../minio/minio.service';

describe('RecordingsController', () => {
  let controller: RecordingsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RecordingsController],
      providers: [
        {
          provide: RecordingsService,
          useValue: {
            findAll: jest.fn(),
            findOne: jest.fn(),
            search: jest.fn(),
            updateTranscription: jest.fn(),
            updateSummary: jest.fn(),
            updateSemantic: jest.fn(),
            updateSegment: jest.fn(),
            regenerateAnalysis: jest.fn(),
            renameSpeaker: jest.fn(),
          },
        },
        {
          provide: MinioService,
          useValue: {
            extractObjectNameFromUrl: jest.fn(),
            getPresignedUrl: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<RecordingsController>(RecordingsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
