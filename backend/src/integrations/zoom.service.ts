import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';

@Injectable()
export class ZoomService {
  private readonly logger = new Logger(ZoomService.name);

  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
  ) {}

  private async getAccessToken(): Promise<string> {
    const accountId = this.configService.get('ZOOM_ACCOUNT_ID');
    const clientId = this.configService.get('ZOOM_CLIENT_ID');
    const clientSecret = this.configService.get('ZOOM_CLIENT_SECRET');

    if (!accountId || !clientId || !clientSecret) {
      throw new Error('Zoom S2S credentials missing in .env');
    }

    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const url = `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${accountId}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
      },
    });

    if (!response.ok) {
      this.logger.error(`Failed to get S2S token: ${await response.text()}`);
      throw new Error('Zoom S2S Auth Failed');
    }
    const data = await response.json();
    return data.access_token;
  }

  async fetchScheduledMeetings(): Promise<any[]> {
    const token = await this.getAccessToken();
    const meetings: any[] = [];
    let nextPageToken: string | undefined = undefined;
    do {
      const url = new URL('https://api.zoom.us/v2/users/me/meetings');
      url.searchParams.set('type', 'scheduled');
      url.searchParams.set('page_size', '300');
      if (nextPageToken) url.searchParams.set('next_page_token', nextPageToken);
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        const err = await response.text();
        this.logger.error(
          `[Zoom] Failed fetching scheduled meetings (${response.status}): ${err}`,
        );
        throw new Error('Failed to fetch scheduled meetings from Zoom');
      }
      const data = await response.json();
      if (Array.isArray(data.meetings)) meetings.push(...data.meetings);
      nextPageToken = data.next_page_token;
    } while (nextPageToken);
    return meetings;
  }

  async createMeeting(
    topic: string,
    startTime?: Date,
    durationMinutes: number = 60,
  ): Promise<any> {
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
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.text();
      this.logger.error(
        `[Zoom] Échec création meeting (${response.status}): ${errorData}`,
      );
      let reason = `HTTP ${response.status}`;
      try {
        const parsed = JSON.parse(errorData);
        reason = parsed.message || parsed.reason || errorData;
      } catch {}
      throw new Error(`[Zoom Meeting] ${reason}`);
    }

    return response.json();
  }

  async fetchMeetingRegistrants(meetingId: string): Promise<any[]> {
    try {
      const token = await this.getAccessToken();
      const response = await fetch(
        `https://api.zoom.us/v2/meetings/${meetingId}/registrants`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
      if (!response.ok) {
        return [];
      }
      const data = await response.json();
      return data.registrants || [];
    } catch (e) {
      this.logger.warn(
        `[Zoom] Could not fetch registrants for meeting ${meetingId}: ${e.message}`,
      );
      return [];
    }
  }
}
