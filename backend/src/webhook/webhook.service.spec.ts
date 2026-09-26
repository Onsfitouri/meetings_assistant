import { Test, TestingModule } from '@nestjs/testing';
import { WebhookService } from './webhook.service';
import { RecordingsService } from '../recordings/recordings.service';
import { MeetingsService } from '../meetings/meetings.service';

describe('WebhookService', () => {
  let service: WebhookService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhookService,
        {
          provide: RecordingsService,
          useValue: {
            createFromWebhook: jest.fn(),
          },
        },
        {
          provide: MeetingsService,
          useValue: {
            findBySessionId: jest.fn(),
            updateStatus: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<WebhookService>(WebhookService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
