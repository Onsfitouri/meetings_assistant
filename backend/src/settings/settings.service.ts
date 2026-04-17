import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Setting } from './settings.entity';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(Setting)
    private repo: Repository<Setting>,
  ) {}

  async findAll(): Promise<Setting[]> {
    return this.repo.find();
  }

  async update(key: string, value: string): Promise<Setting> {
    let setting = await this.repo.findOne({ where: { key } });
    if (!setting) {
      setting = this.repo.create({ key, value });
    } else {
      setting.value = value;
    }
    return this.repo.save(setting);
  }
}