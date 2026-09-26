import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  ActivityLog,
  ActivityCategory,
  ActivityStatus,
} from './activity-log.entity';

export interface LogActivityDto {
  action: string;
  description?: string;
  details?: string;
  category: ActivityCategory;
  status?: ActivityStatus;
  userId?: string;
  userEmail?: string;
  userName?: string;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class ActivityLogsService {
  constructor(
    @InjectRepository(ActivityLog)
    private readonly logRepo: Repository<ActivityLog>,
  ) {}

  async log(dto: LogActivityDto): Promise<void> {
    const entry = this.logRepo.create({
      ...dto,
      status: dto.status ?? ActivityStatus.SUCCESS,
    });
    await this.logRepo.save(entry).catch((err) => {
      console.error('[ActivityLog] Failed to save log:', err);
    });
  }

  async findAll(filters: {
    category?: ActivityCategory;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ActivityLog[]; total: number }> {
    const { category, search, page = 1, limit = 50 } = filters;

    const qb = this.logRepo.createQueryBuilder('log');

    if (category) {
      qb.andWhere('log.category = :category', { category });
    }

    if (search) {
      qb.andWhere(
        '(log.action ILIKE :s OR log.description ILIKE :s OR log.userEmail ILIKE :s OR log.userName ILIKE :s)',
        { s: `%${search}%` },
      );
    }

    qb.orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getStats(): Promise<{
    eventsToday: number;
    logins: number;
    meetingsCreated: number;
    alerts: number;
  }> {
    return this.getStatsForTimezone('Europe/Paris');
  }

  async getStatsForTimezone(timezone = 'Europe/Paris') {
    const { start, end } = this.getDayBounds(timezone);

    const [eventsToday, logins, meetingsCreated, alerts] = await Promise.all([
      this.logRepo.count({ where: { createdAt: Between(start, end) } }),
      this.logRepo.count({
        where: {
          category: ActivityCategory.LOGIN,
          createdAt: Between(start, end),
        },
      }),
      this.logRepo.count({
        where: {
          category: ActivityCategory.MEETING,
          createdAt: Between(start, end),
        },
      }),
      this.logRepo.count({
        where: {
          status: ActivityStatus.ERROR,
          createdAt: Between(start, end),
        },
      }),
    ]);

    return { eventsToday, logins, meetingsCreated, alerts };
  }

  private getDayBounds(timezone: string): { start: Date; end: Date } {
    let formatter: Intl.DateTimeFormat;
    try {
      formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Paris',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
      timezone = 'Europe/Paris';
    }

    const parts = Object.fromEntries(
      formatter
        .formatToParts(new Date())
        .filter(({ type }) => type !== 'literal')
        .map(({ type, value }) => [type, Number(value)]),
    ) as Record<string, number>;
    const localMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
    const offset = this.getTimezoneOffset(localMidnight, timezone);
    const start = new Date(localMidnight - offset);
    const nextLocalMidnight = localMidnight + 24 * 60 * 60 * 1000;
    const nextOffset = this.getTimezoneOffset(nextLocalMidnight, timezone);

    return { start, end: new Date(nextLocalMidnight - nextOffset) };
  }

  private getTimezoneOffset(timestamp: number, timezone: string): number {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(new Date(timestamp))
        .filter(({ type }) => type !== 'literal')
        .map(({ type, value }) => [type, Number(value)]),
    ) as Record<string, number>;

    return Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ) - timestamp;
  }

  async exportCsv(): Promise<string> {
    const { data } = await this.findAll({ limit: 10000 });
    const header =
      'ID,Action,Catégorie,Statut,Description,Utilisateur,Email,IP,Date';
    const rows = data.map((l) =>
      [
        l.id,
        `"${l.action}"`,
        l.category,
        l.status,
        `"${(l.description || '').replace(/"/g, '""')}"`,
        `"${l.userName || ''}"`,
        l.userEmail || '',
        l.ipAddress || '',
        l.createdAt.toISOString(),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }

  /** Purge automatique des logs de plus de 90 jours — lancée chaque nuit à 2h */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async purgeOldLogs(): Promise<void> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 90);
    const result = await this.logRepo
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoff', { cutoff })
      .execute();
    console.log(
      `[ActivityLog] Purge: ${result.affected} logs supprimés (> 90 jours)`,
    );
  }
}
