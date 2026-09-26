import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum ActivityCategory {
  LOGIN = 'login',
  MEETING = 'meeting',
  USER = 'user',
  SETTINGS = 'settings',
  ERROR = 'error',
}

export enum ActivityStatus {
  SUCCESS = 'success',
  WARNING = 'warning',
  ERROR = 'error',
}

@Entity('activity_logs')
@Index(['createdAt'])
@Index(['category'])
@Index(['userId'])
export class ActivityLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  action: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  details: string;

  @Column({
    type: 'enum',
    enum: ActivityCategory,
    default: ActivityCategory.LOGIN,
  })
  category: ActivityCategory;

  @Column({
    type: 'enum',
    enum: ActivityStatus,
    default: ActivityStatus.SUCCESS,
  })
  status: ActivityStatus;

  @Column({ nullable: true })
  userId: string;

  @Column({ nullable: true })
  userEmail: string;

  @Column({ nullable: true })
  userName: string;

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @CreateDateColumn()
  createdAt: Date;
}
