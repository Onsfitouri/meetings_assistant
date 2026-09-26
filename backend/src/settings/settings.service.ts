import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Setting } from './settings.entity';
import { Recording } from '../recordings/recording.entity';
import { AiScore } from '../scoring/ai-score.entity';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(Setting)
    private repo: Repository<Setting>,

    @InjectRepository(Recording)
    private recordingRepo: Repository<Recording>,

    @InjectRepository(AiScore)
    private scoreRepo: Repository<AiScore>,

    @InjectRepository(Meeting)
    private meetingRepo: Repository<Meeting>,

    @InjectRepository(User)
    private userRepo: Repository<User>,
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

  /**
   * Charge les préférences d'un utilisateur spécifique.
   */
  async getUserPrefs(userId: string): Promise<Record<string, string>> {
    const prefix = `user_${userId}_`;
    const settings = await this.repo.find();

    const userPrefs: Record<string, string> = {};
    for (const s of settings) {
      if (s.key.startsWith(prefix)) {
        const cleanKey = s.key.replace(prefix, '');
        userPrefs[cleanKey] = s.value;
      }
    }
    return userPrefs;
  }

  /**
   * Sauvegarde un dictionnaire de préférences pour un utilisateur en DB.
   */
  async saveUserPrefs(
    userId: string,
    prefs: Record<string, any>,
  ): Promise<boolean> {
    const prefix = `user_${userId}_`;
    for (const [key, val] of Object.entries(prefs)) {
      if (val === undefined || val === null) continue;
      const fullKey = `${prefix}${key}`;
      const strValue =
        typeof val === 'object' ? JSON.stringify(val) : String(val);
      await this.update(fullKey, strValue);
    }
    return true;
  }

  /**
   * Calcule en temps réel les VRAIS quotas et statistiques d'utilisation depuis PostgreSQL.
   */
  async getRealUsage(user: User): Promise<{
    transcriptionHours: number;
    transcriptionCount: number;
    totalMeetings: number;
    aiCallsCount: number;
    storageUsedGb: number;
    storageMaxGb: number;
    userRole: string;
    teamName: string | null;
  }> {
    // 1. Calcul des durées et nombre de recordings
    const recordings = await this.recordingRepo.find({
      select: ['id', 'duration'],
    });
    const totalDurationSeconds = recordings.reduce(
      (acc, r) => acc + (r.duration || 0),
      0,
    );
    const transcriptionHours = parseFloat(
      (totalDurationSeconds / 3600).toFixed(2),
    );
    const transcriptionCount = recordings.length;

    // 2. Nombre total de réunions
    const totalMeetings = await this.meetingRepo.count();

    // 3. Nombre d'appels / évaluations IA
    const aiCallsCount = await this.scoreRepo.count();

    // 4. Estimation de l'espace de stockage MinIO réel
    // Basé sur 1.2 MB par minute d'audio + métadonnées
    const estimatedGb =
      totalDurationSeconds * 0.00002 + transcriptionCount * 0.01;
    const storageUsedGb = parseFloat(Math.max(estimatedGb, 0.15).toFixed(2));

    return {
      transcriptionHours,
      transcriptionCount,
      totalMeetings,
      aiCallsCount,
      storageUsedGb,
      storageMaxGb: 50.0, // Quota alloué au projet PFE
      userRole: user.role,
      teamName: user.team ? user.team.name : null,
    };
  }
}
