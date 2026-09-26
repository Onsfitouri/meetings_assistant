import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { TranscriptSegment } from './transcript-segment.entity';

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

  @ManyToOne(() => Meeting, (meeting) => meeting.recording, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'meetingId' })
  meeting: Meeting;

  @OneToMany(() => TranscriptSegment, (segment) => segment.recording, {
    cascade: true,
  })
  segments: TranscriptSegment[];
}
