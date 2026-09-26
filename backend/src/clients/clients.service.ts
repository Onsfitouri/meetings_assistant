import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Client } from './client.entity';

@Injectable()
export class ClientsService {
  constructor(
    @InjectRepository(Client)
    private repo: Repository<Client>,
  ) {}

  async create(name: string) {
    const client = this.repo.create({ name });
    return this.repo.save(client);
  }

  async findAll() {
    return this.repo.find();
  }

  async findOne(id: string) {
    const client = await this.repo.findOne({ where: { id } });
    if (!client) throw new NotFoundException('Client not found');
    return client;
  }

  async update(id: string, name: string) {
    const client = await this.findOne(id);
    client.name = name;
    return this.repo.save(client);
  }

  async remove(id: string) {
    const client = await this.findOne(id);
    await this.repo.remove(client);
  }
}
