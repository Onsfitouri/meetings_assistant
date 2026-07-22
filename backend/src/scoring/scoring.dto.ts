import { IsString, IsOptional, IsObject, IsEnum } from 'class-validator';
import { ScoreType } from './ai-score.entity';

export class CreateScoreDto {
  @IsEnum(ScoreType)
  type: ScoreType;

  @IsOptional()
  @IsString()
  recordingId?: string;

  @IsOptional()
  @IsString()
  chatId?: string;

  @IsObject()
  scores: {
    transcription?: Record<string, any>;
    diarization?: Record<string, any>;
    summary?: Record<string, any>;
    rag?: Record<string, any>;
  };

  @IsOptional()
  computationDurationMs?: number;

  @IsOptional()
  computedAt?: string;
}
