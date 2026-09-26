import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

export enum NotificationType {
  MEETING_TRANSCRIBED = 'meeting_transcribed',
  ACTION_ASSIGNED = 'action_assigned',
  MEETING_SCHEDULED = 'meeting_scheduled',
  NOTE_SHARED = 'note_shared',
  TEAM_MEMBER_JOINED = 'team_member_joined',
  MEETING_REMINDER = 'meeting_reminder',
}

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column()
  message: string;

  @Column({
    type: 'enum',
    enum: NotificationType,
    default: NotificationType.MEETING_SCHEDULED,
  })
  type: NotificationType;

  @Column({ default: false })
  isRead: boolean;

  @Column({ nullable: true })
  link: string; // ex: "/meeting/uuid"

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @CreateDateColumn()
  createdAt: Date;
}
