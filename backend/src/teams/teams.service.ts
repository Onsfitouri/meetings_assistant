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

  async create(name: string, departmentId: string): Promise<Team> {
    // On crée l'objet avec les IDs fournis
    const team = this.teamRepository.create({
      name,
      department: { id: departmentId }
    });
    return this.teamRepository.save(team);
  }

  async findAll(): Promise<Team[]> {
    return this.teamRepository.find({ relations: ['department'] }); // On charge le département associé
  }

  async findOne(id: string): Promise<Team> {
    const team = await this.teamRepository.findOne({ 
      where: { id }, 
      relations: ['department'] 
    });
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }

  async update(id: string, attrs: Partial<Team>): Promise<Team> {
    const team = await this.findOne(id);
    // Gestion manuelle si on change le département
    if (attrs.department) {
      team.department = { id: attrs.department } as any;
      delete attrs.department; // On évite les conflits
    }
    Object.assign(team, attrs);
    return this.teamRepository.save(team);
  }

  async remove(id: string): Promise<void> {
    const team = await this.findOne(id);
    await this.teamRepository.remove(team);
  }
}