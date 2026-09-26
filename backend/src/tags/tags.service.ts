import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tag } from './tag.entity';

@Injectable()
export class TagsService {
  constructor(
    @InjectRepository(Tag)
    private tagsRepository: Repository<Tag>,
  ) {}

  findAll(): Promise<Tag[]> {
    return this.tagsRepository.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<Tag> {
    const tag = await this.tagsRepository.findOne({ where: { id } });
    if (!tag) {
      throw new NotFoundException(`Tag with ID ${id} not found`);
    }
    return tag;
  }

  async create(name: string, color?: string): Promise<Tag> {
    const existing = await this.tagsRepository.findOne({ where: { name } });
    if (existing) {
      throw new ConflictException(`Tag with name "${name}" already exists`);
    }
    const tag = this.tagsRepository.create({ name, color });
    return this.tagsRepository.save(tag);
  }

  async update(id: string, name?: string, color?: string): Promise<Tag> {
    const tag = await this.findOne(id);
    if (name) tag.name = name;
    if (color) tag.color = color;
    return this.tagsRepository.save(tag);
  }

  async remove(id: string): Promise<void> {
    const result = await this.tagsRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Tag with ID ${id} not found`);
    }
  }
}
