import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './department.entity'; // Assurez-vous que l'entité est exportée

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
  ) {}

  async create(name: string): Promise<Department> {
    const department = this.departmentRepository.create({ name });
    return this.departmentRepository.save(department);
  }

  async findAll(): Promise<Department[]> {
    return this.departmentRepository.find({
      relations: ['teams', 'teams.client', 'teams.members', 'employees'],
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Department> {
    const department = await this.departmentRepository.findOne({
      where: { id },
      relations: ['teams', 'teams.client', 'teams.members', 'employees'],
    });
    if (!department) throw new NotFoundException('Department not found');
    return department;
  }

  async update(id: string, name: string): Promise<Department> {
    const department = await this.findOne(id);
    department.name = name;
    return this.departmentRepository.save(department);
  }

  async remove(id: string): Promise<void> {
    const department = await this.findOne(id);
    await this.departmentRepository.remove(department);
  }
}
