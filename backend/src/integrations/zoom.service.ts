import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ZoomService {
  private readonly logger = new Logger(ZoomService.name);

  constructor(private configService: ConfigService) {}

  private async getAccessToken(): Promise<string> {
    const accountId = this.configService.get('ZOOM_ACCOUNT_ID');
    const clientId = this.configService.get('ZOOM_CLIENT_ID');
    const clientSecret = this.configService.get('ZOOM_CLIENT_SECRET');

    if (!accountId || !clientId || !clientSecret) {
        throw new Error('Les clés Zoom (ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET) ne sont pas configurées dans .env');
    }

    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${accountId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      this.logger.error(`[Zoom] Échec Auth S2S (${response.status}): ${errText}`);
      let reason = `HTTP ${response.status}`;
      try {
        const parsed = JSON.parse(errText);
        reason = parsed.reason || parsed.error_description || parsed.message || errText;
      } catch {}
      throw new Error(`[Zoom Auth] ${reason}`);
    }

    const data: any = await response.json();
    return data.access_token;
  }

  async createMeeting(topic: string, startTime?: Date, durationMinutes: number = 60): Promise<any> {
    const token = await this.getAccessToken();

    const payload: any = {
      topic,
      type: startTime ? 2 : 1, // 2 = scheduled, 1 = instant
      duration: durationMinutes,
      settings: {
        host_video: true,
        participant_video: true,
        join_before_host: true,
        mute_upon_entry: true,
        auto_recording: 'local', // Très important pour forcer l'enregistrement local et utiliser notre Watcher !
      },
    };

    if (startTime) {
      payload.start_time = startTime.toISOString();
    }

    const response = await fetch('https://api.zoom.us/v2/users/me/meetings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.text();
      this.logger.error(`[Zoom] Échec création meeting (${response.status}): ${errorData}`);
      let reason = `HTTP ${response.status}`;
      try {
        const parsed = JSON.parse(errorData);
        reason = parsed.message || parsed.reason || errorData;
      } catch {}
      throw new Error(`[Zoom Meeting] ${reason}`);
    }

    return response.json();
  }
}
