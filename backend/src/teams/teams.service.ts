import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Team } from './team.entity';
import { User } from '../users/user.entity';
import { Department } from '../departments/department.entity';
import { Client } from '../clients/client.entity';
import { UserRole } from '../users/role.enum';

@Injectable()
export class TeamsService {
  constructor(
    @InjectRepository(Team)
    private teamRepository: Repository<Team>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    @InjectRepository(Client)
    private clientRepository: Repository<Client>,
  ) {}

  async create(name: string, departmentId: string, clientId?: string): Promise<Team> {
    const team = this.teamRepository.create({
      name,
      department: { id: departmentId },
      client: clientId ? { id: clientId } : undefined
    });
    return this.teamRepository.save(team);
  }

  async findAll(): Promise<Team[]> {
    return this.teamRepository.find({
      relations: ['department', 'client', 'members'],
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Team> {
    const team = await this.teamRepository.findOne({
      where: { id },
      relations: ['department', 'client', 'members'],
    });
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }

  async getMyTeam(user: User) {
    // 1. Charger les contacts RH globaux
    const hrContacts = await this.userRepository.find({
      where: [
        { role: UserRole.HR },
        { department: { name: 'Ressources Humaines' } },
      ],
      select: ['id', 'name', 'email', 'avatar', 'jobTitle', 'role'],
    });

    if (!user.team?.id) {
      return {
        team: null,
        department: user.department || null,
        teamLead: null,
        hrContacts,
        members: [],
        message: "Vous n'êtes assigné à aucune équipe pour le moment.",
      };
    }

    const team = await this.findOne(user.team.id);

    // Trouver le team lead
    const teamLead = team.members?.find(m => m.role === UserRole.TEAM_LEAD) || null;

    // Membres nettoyés (sans mot de passe)
    const members = (team.members || []).map(m => ({
      id: m.id,
      name: m.name,
      email: m.email,
      avatar: m.avatar,
      role: m.role,
      jobTitle: m.jobTitle,
      isActive: m.isActive,
    }));

    return {
      team: {
        id: team.id,
        name: team.name,
        department: team.department,
        client: team.client,
      },
      department: team.department,
      client: team.client,
      teamLead: teamLead ? {
        id: teamLead.id,
        name: teamLead.name,
        email: teamLead.email,
        avatar: teamLead.avatar,
        jobTitle: teamLead.jobTitle,
        role: teamLead.role,
      } : null,
      hrContacts,
      members,
    };
  }

  async update(id: string, attrs: any): Promise<Team> {
    const team = await this.findOne(id);
    
    if (attrs.departmentId) {
      team.department = { id: attrs.departmentId } as any;
      delete attrs.departmentId;
    }
    
    if (attrs.clientId) {
      team.client = { id: attrs.clientId } as any;
      delete attrs.clientId;
    }

    Object.assign(team, attrs);
    return this.teamRepository.save(team);
  }

  async remove(id: string): Promise<void> {
    const team = await this.findOne(id);
    await this.teamRepository.remove(team);
  }

  async seedHierarchy() {
    // 1. Déclarer les Départements SSII
    const deptNames = ['Ressources Humaines', 'Technique', 'Innovation Center'];
    const deptMap = new Map<string, Department>();

    for (const dName of deptNames) {
      let dept = await this.departmentRepository.findOne({ where: { name: dName } });
      if (!dept) {
        dept = await this.departmentRepository.save(this.departmentRepository.create({ name: dName }));
      }
      deptMap.set(dName, dept);
    }

    // 2. Déclarer les Clients SSII
    const clientNames = ['BNP Paribas', 'Société Générale'];
    const clientMap = new Map<string, Client>();

    for (const cName of clientNames) {
      let client = await this.clientRepository.findOne({ where: { name: cName } });
      if (!client) {
        client = await this.clientRepository.save(this.clientRepository.create({ name: cName }));
      }
      clientMap.set(cName, client);
    }

    // 3. Déclarer les Équipes SSII
    const teamConfigs = [
      { name: 'Équipe Recrutement & Talents', dept: 'Ressources Humaines', client: null },
      { name: 'Équipe Client BNP', dept: 'Technique', client: 'BNP Paribas' },
      { name: 'Équipe Sécurité', dept: 'Technique', client: null },
      { name: 'Équipe AI Lab', dept: 'Innovation Center', client: 'Société Générale' },
      { name: 'Équipe R&D Interne', dept: 'Innovation Center', client: null },
    ];

    const teamMap = new Map<string, Team>();

    for (const tConfig of teamConfigs) {
      let team = await this.teamRepository.findOne({ where: { name: tConfig.name } });
      const dept = deptMap.get(tConfig.dept)!;
      const client = tConfig.client ? clientMap.get(tConfig.client) : undefined;

      if (!team) {
        team = await this.teamRepository.save(this.teamRepository.create({
          name: tConfig.name,
          department: dept,
          client: client,
        }));
      } else {
        team.department = dept;
        team.client = client || null as any;
        team = await this.teamRepository.save(team);
      }
      teamMap.set(tConfig.name, team);
    }

    // 4. Déclarer les Utilisateurs de test
    const defaultPassword = await bcrypt.hash('Password123!', 10);
    const adminPassword = await bcrypt.hash('Admin123!', 10);

    const userConfigs = [
      {
        email: 'admin@meetmind.com',
        name: 'Admin Principal',
        role: UserRole.ADMIN,
        jobTitle: 'Directeur Général / Admin SSII',
        dept: 'Technique',
        team: null,
        password: adminPassword,
      },
      {
        email: 'rh@meetmind.com',
        name: 'Sarah Mansour',
        role: UserRole.HR,
        jobTitle: 'Responsable RH & Onboarding',
        dept: 'Ressources Humaines',
        team: 'Équipe Recrutement & Talents',
        password: defaultPassword,
      },
      // Technique — Client BNP
      {
        email: 'lead.bnp@meetmind.com',
        name: 'Karim Benali',
        role: UserRole.TEAM_LEAD,
        jobTitle: 'Lead Tech Fullstack (BNP Paribas)',
        dept: 'Technique',
        team: 'Équipe Client BNP',
        password: defaultPassword,
      },
      {
        email: 'dev1.bnp@meetmind.com',
        name: 'Thomas Laurent',
        role: UserRole.EMPLOYEE,
        jobTitle: 'Développeur Senior Node.js',
        dept: 'Technique',
        team: 'Équipe Client BNP',
        password: defaultPassword,
      },
      {
        email: 'dev2.bnp@meetmind.com',
        name: 'Yasmine Triki',
        role: UserRole.EMPLOYEE,
        jobTitle: 'Développeuse Frontend React/Next.js',
        dept: 'Technique',
        team: 'Équipe Client BNP',
        password: defaultPassword,
      },
      // Technique — Transversal / Sécurité
      {
        email: 'lead.secu@meetmind.com',
        name: 'Alexis Moreau',
        role: UserRole.TEAM_LEAD,
        jobTitle: 'Lead Security Engineer',
        dept: 'Technique',
        team: 'Équipe Sécurité',
        password: defaultPassword,
      },
      {
        email: 'secu1@meetmind.com',
        name: 'Inès Bouzid',
        role: UserRole.EMPLOYEE,
        jobTitle: 'Analyste Cybersécurité',
        dept: 'Technique',
        team: 'Équipe Sécurité',
        password: defaultPassword,
      },
      // Innovation Center — Client SocGen
      {
        email: 'lead.ai@meetmind.com',
        name: 'David Chen',
        role: UserRole.TEAM_LEAD,
        jobTitle: 'Lead AI Scientist (Société Générale)',
        dept: 'Innovation Center',
        team: 'Équipe AI Lab',
        password: defaultPassword,
      },
      {
        email: 'dev.ai@meetmind.com',
        name: 'Sonia Khemir',
        role: UserRole.EMPLOYEE,
        jobTitle: 'Ingénieure Machine Learning / NLP',
        dept: 'Innovation Center',
        team: 'Équipe AI Lab',
        password: defaultPassword,
      },
    ];

    let createdCount = 0;
    let updatedCount = 0;

    for (const uConfig of userConfigs) {
      let user = await this.userRepository.findOne({ where: { email: uConfig.email } });
      const dept = deptMap.get(uConfig.dept)!;
      const team = uConfig.team ? teamMap.get(uConfig.team) : null;

      if (!user) {
        user = this.userRepository.create({
          email: uConfig.email,
          name: uConfig.name,
          role: uConfig.role,
          jobTitle: uConfig.jobTitle,
          password: uConfig.password,
          department: dept,
          team: team || undefined,
          isActive: true,
        });
        await this.userRepository.save(user);
        createdCount++;
      } else {
        user.role = uConfig.role;
        user.jobTitle = uConfig.jobTitle;
        user.department = dept;
        user.team = team || null as any;
        user.isActive = true;
        await this.userRepository.save(user);
        updatedCount++;
      }
    }

    return {
      success: true,
      message: `Hiérarchie SSII initialisée avec succès. ${createdCount} utilisateur(s) créé(s), ${updatedCount} mis à jour.`,
      departments: Array.from(deptMap.keys()),
      teams: Array.from(teamMap.keys()),
    };
  }
}