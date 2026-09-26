import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Recording } from './recording.entity';

@Entity('transcript_segments')
export class TranscriptSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  speaker: string;

  @Column({ type: 'float', nullable: true })
  startTime: number;

  @Column({ type: 'float', nullable: true })
  endTime: number;

  @Column({ type: 'text' })
  text: string;

  @Column({ nullable: true })
  editedBy: string;

  @ManyToOne(() => Recording, (recording) => recording.segments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'recordingId' })
  recording: Recording;

  @Column()
  recordingId: string;

  @CreateDateColumn()
  createdAt: Date;
}
