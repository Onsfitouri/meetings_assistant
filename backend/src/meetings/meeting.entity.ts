// src/meetings/meeting.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToOne,
  JoinColumn,
  ManyToMany,
  JoinTable,
} from 'typeorm';
import { Team } from '../teams/team.entity';
import { User } from '../users/user.entity';
import { Recording } from '../recordings/recording.entity';
import { Tag } from '../tags/tag.entity';

export enum MeetingStatus {
  SCHEDULED = 'scheduled', // Planifiée
  IN_PROGRESS = 'in_progress', // En cours
  PROCESSED = 'processed', // Terminée et analyse IA disponible
  CANCELLED = 'cancelled', // Annulée
}

export enum PlatformType {
  JITSI = 'jitsi',
  TEAMS = 'teams',
  ZOOM = 'zoom',
  GOOGLE_MEET = 'google_meet',
  OTHER = 'other',
}

@Entity('meetings')
export class Meeting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ nullable: true })
  description: string;

  // Lien vers l'équipe (Pour le filtrage des accès)
  @ManyToOne(() => Team, { eager: true })
  @JoinColumn()
  team: Team;

  // Lien vers l'organisateur (L'utilisateur qui a créé la réunion)
  @ManyToOne(() => User, { eager: true })
  @JoinColumn()
  organizer: User;

  // Participants invités à la réunion
  @ManyToMany(() => User, { eager: true })
  @JoinTable({
    name: 'meeting_participants',
    joinColumn: { name: 'meeting_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
  })
  participants: User[];

  // Tags associés à la réunion
  @ManyToMany(() => Tag, (tag) => tag.meetings, { eager: true })
  @JoinTable({
    name: 'meeting_tags',
    joinColumn: { name: 'meeting_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'tag_id', referencedColumnName: 'id' },
  })
  tags: Tag[];

  // Lien vers l'enregistrement (1 Meeting = 1 Recording Jitsi)
  // Nullable car la réunion peut être créée avant que l'enregistrement ne soit prêt
  @OneToOne(() => Recording, (recording) => recording.meeting, {
    nullable: true,
    eager: true,
  })
  recording: Recording;

  @Column({ default: false })
  isRecorded: boolean;

  @Column({ type: 'text', nullable: true })
  chatHistory: string;

  @Column({
    type: 'enum',
    enum: MeetingStatus,
    default: MeetingStatus.SCHEDULED,
  })
  status: MeetingStatus;

  @Column({ nullable: true })
  zoomMeetingId: string;

  @Column({ type: 'enum', enum: PlatformType, default: PlatformType.JITSI })
  platform: PlatformType;

  @Column({ nullable: true })
  jitsiRoomName: string;

  @Column({ nullable: true })
  jitsiRoomUrl: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  startTime: Date;
  @Column({ nullable: true })
  endTime: Date;

  @Column({ nullable: true })
  outlookEventId: string;

  // ID de la réunion Teams Online (format : MSp...)
  // Récupéré depuis l'event Graph onlineMeeting.joinUrl ou via l'API
  @Column({ nullable: true, type: 'text' })
  teamsOnlineMeetingId: string;

  // Indique si la transcription Teams a déjà été récupérée depuis Graph
  @Column({ default: false })
  teamsTranscriptFetched: boolean;

  // Indique si le rappel par email à T-30 minutes a été envoyé aux participants
  @Column({ default: false })
  reminder30MinSent: boolean;
}
