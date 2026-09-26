import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { UserRole } from './role.enum';
import { Department } from '../departments/department.entity';
import { Team } from '../teams/team.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Exclude()
  @Column({ nullable: true })
  password: string;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.EMPLOYEE })
  role: UserRole;

  @Column({ nullable: true })
  jobTitle: string;

  @ManyToOne(() => Department, { eager: true })
  @JoinColumn()
  department: Department;

  @ManyToOne(() => Team, { nullable: true, eager: true })
  @JoinColumn()
  team: Team;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  googleId: string;

  @Column({ nullable: true })
  avatar: string;

  @Column({ nullable: true })
  outlookAccessToken: string;

  @Column({ nullable: true, type: 'text' })
  outlookRefreshToken: string;

  @Column({ nullable: true, type: 'timestamp' })
  outlookExpiresAt: Date;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'text', nullable: true })
  setupToken: string | null;

  @Column({ type: 'timestamp', nullable: true })
  setupTokenExpires: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
