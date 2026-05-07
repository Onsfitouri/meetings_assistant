import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

export enum ChatStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('assistant_chats')
export class AssistantChat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  question: string;

  @Column({ type: 'text', nullable: true })
  answer: string;

  @Column({ type: 'jsonb', nullable: true })
  sources: any;

  @Column({
    type: 'enum',
    enum: ChatStatus,
    default: ChatStatus.PENDING,
  })
  status: ChatStatus;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column()
  userId: string;

  @Column({ nullable: true })
  recordingId: string;

  @CreateDateColumn()
  createdAt: Date;
}
