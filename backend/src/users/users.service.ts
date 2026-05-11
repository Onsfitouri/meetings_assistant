import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from './user.entity';
import { UserRole } from './role.enum';
import { Department } from '../departments/department.entity';
import { Team } from '../teams/team.entity';
import { MailerService } from '../mailer/mailer.service';
import * as crypto from 'crypto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private mailerService: MailerService,
  ) { }

  async create(data: {
    name: string;
    email: string;
    password?: string;
    role?: UserRole;
    googleId?: string;
    avatar?: string;
    jobTitle?: string;
    departmentId?: string;
    teamId?: string;
  }): Promise<User> {
    const existing = await this.userRepository.findOne({ where: { email: data.email } });
    if (existing) throw new ConflictException('Email already exists');
    // 1. On sépare les IDs des autres données
    const { departmentId, teamId, password, ...userData } = data;
    // 2. Création de l'utilisateur avec les champs simples
    const user = this.userRepository.create({
      ...userData,
      password: password ? await bcrypt.hash(password, 10) : undefined,
    });
    // 3. On assigne les relations (si les IDs sont fournis)
    if (departmentId) {
      user.department = { id: departmentId } as Department;
    }
    if (teamId) {
      user.team = { id: teamId } as Team;
    }

    // --- NEW: Account Invitation Logic ---
    const token = crypto.randomBytes(32).toString('hex');
    user.setupToken = token;
    // Expire dans 24 heures
    user.setupTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    user.isActive = false; // Désactivé jusqu'à ce que le mot de passe soit configuré

    const savedUser = await this.userRepository.save(user);

    // Envoi de l'email (en arrière-plan pour ne pas bloquer l'admin)
    this.mailerService.sendInvitationEmail(savedUser, token).catch(err => {
      console.error('Failed to send invitation email:', err);
    });

    return savedUser;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { email } });
  }

  async findById(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException(`User #${id} not found`);
    return user;
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.find();
  }

  async findByTeam(teamId: string): Promise<User[]> {
    return this.userRepository.find({
      where: { team: { id: teamId } },
      select: ['id', 'name', 'email', 'avatar', 'jobTitle']
    });
  }

  async validatePassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password);
  }
  async findByGoogleId(googleId: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { googleId } });
  }

  async update(id: string, data: Partial<User> & { departmentId?: string; teamId?: string }): Promise<User> {
    const user = await this.findById(id);

    // 1. Gestion du mot de passe
    if (data.password) {
      data.password = await bcrypt.hash(data.password, 10);
    }

    // 2. Gestion des relations
    const { departmentId, teamId, ...simpleData } = data;

    // Mise à jour des champs simples
    Object.assign(user, simpleData);

    // Mise à jour des relations
    // On utilise 'as any' pour éviter l'erreur de type strict entre l'objet partiel et l'entité
    if (departmentId !== undefined) {
      user.department = departmentId ? { id: departmentId } as any : null;
    }
    if (teamId !== undefined) {
      user.team = teamId ? { id: teamId } as any : null;
    }

    return this.userRepository.save(user);
  }

  async remove(id: string): Promise<void> {
    const user = await this.findById(id);
    await this.userRepository.remove(user);
  }

  async verifySetupToken(token: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { setupToken: token },
      relations: ['team', 'department']
    });

    if (!user) throw new NotFoundException('Lien d\'invitation invalide.');

    if (!user.setupTokenExpires || user.setupTokenExpires < new Date()) {
      throw new ConflictException('Le lien d\'invitation a expiré.');
    }

    return user;
  }

  async setupAccount(token: string, password: string): Promise<void> {
    const user = await this.verifySetupToken(token);

    user.password = await bcrypt.hash(password, 10);
    user.setupToken = null;
    user.setupTokenExpires = null;
    user.isActive = true;

    await this.userRepository.save(user);
  }
}
