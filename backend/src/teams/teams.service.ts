import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Team } from './team.entity'; // Assurez-vous d'importer l'entité Team

@Injectable()
export class TeamsService {
  constructor(
    @InjectRepository(Team)
    private teamRepository: Repository<Team>,
  ) {}

  async create(name: string, departmentId: string, clientId?: string): Promise<Team> {
    // On crée l'objet avec les IDs fournis
    const team = this.teamRepository.create({
      name,
      department: { id: departmentId },
      client: clientId ? { id: clientId } : undefined
    });
    return this.teamRepository.save(team);
  }

  async findAll(): Promise<Team[]> {
    return this.teamRepository.find({ relations: ['department', 'client'] }); // On charge le département et le client associés
  }

  async findOne(id: string): Promise<Team> {
    const team = await this.teamRepository.findOne({ 
      where: { id }, 
      relations: ['department', 'client'] 
    });
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }

  async update(id: string, attrs: any): Promise<Team> {
    const team = await this.findOne(id);
    
    // Gestion manuelle si on change le département
    if (attrs.departmentId) {
      team.department = { id: attrs.departmentId } as any;
      delete attrs.departmentId;
    }
    
    // Gestion manuelle si on change le client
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
}