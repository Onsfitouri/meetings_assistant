import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  RelationId,
} from 'typeorm';
import { Department } from '../departments/department.entity';
import { Client } from '../clients/client.entity';
import { User } from '../users/user.entity';

@Entity('teams')
export class Team {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @ManyToOne(() => Department, (department) => department.teams)
  @JoinColumn()
  department: Department;

  @RelationId((team: Team) => team.department)
  departmentId: string;

  @ManyToOne(() => Client, (client) => client.teams, { nullable: true })
  @JoinColumn()
  client: Client;

  @RelationId((team: Team) => team.client)
  clientId: string;

  @OneToMany(() => User, (user) => user.team)
  members: User[];
}
