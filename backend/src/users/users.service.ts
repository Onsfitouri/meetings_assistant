import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from './user.entity';
import { UserRole } from './role.enum';
import { DepartmentType } from './department.enum';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  async create(data: {
    name: string;
    email: string;
    password?: string;
    role?: UserRole;
    department?: DepartmentType;
    googleId?: string;
    avatar?: string;
  }): Promise<User> {
    const existing = await this.userRepository.findOne({ where: { email: data.email } });
    if (existing) throw new ConflictException('Email already exists');

    const user = this.userRepository.create({
      ...data,
      password: data.password ? await bcrypt.hash(data.password, 10) : undefined,
    });
    return this.userRepository.save(user);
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

  async validatePassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password);
  }
}