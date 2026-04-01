import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum RecordingStatus {
  UPLOADED = 'uploaded',
  TRANSCRIBING = 'transcribing',
  TRANSCRIBED = 'transcribed',
  SUMMARIZING = 'summarizing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('recordings')
export class Recording {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  sessionId: string;

  @Column()
  minioUrl: string;

  @Column({ nullable: true })
  duration: number;

  @Column({
    type: 'enum',
    enum: RecordingStatus,
    default: RecordingStatus.UPLOADED,
  })
  status: RecordingStatus;

  @Column({ nullable: true })
  transcription: string;

  @Column({ nullable: true })
  summary: string;

  @Column({ nullable: true })
  semanticAnalysis: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  speakers: string;

  @Column({ nullable: true })
  diarization: string;
}
