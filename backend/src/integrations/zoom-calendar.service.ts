import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  Meeting,
  MeetingStatus,
  PlatformType,
} from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { ZoomService } from './zoom.service';

@Injectable()
export class ZoomCalendarService {
  private readonly logger = new Logger(ZoomCalendarService.name);

  constructor(
    @InjectRepository(Meeting)
    private readonly meetingRepository: Repository<Meeting>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly zoomService: ZoomService,
  ) {}

  async syncMeetings(
    user: User,
  ): Promise<{ created: number; updated: number; totalFetched: number }> {
    this.logger.log(`Starting Zoom Calendar Sync for user: ${user.email}`);

    let createdCount = 0;
    let updatedCount = 0;

    try {
      const zoomMeetings = await this.zoomService.fetchScheduledMeetings();
      this.logger.log(`Fetched ${zoomMeetings.length} scheduled Zoom meetings`);

      for (const zoomMeeting of zoomMeetings) {
        // Zoom meeting ID can be a number or string. Let's convert to string.
        const zoomId = zoomMeeting.id.toString();

        // 1. Check if meeting already exists in DB
        let meeting = await this.meetingRepository.findOne({
          where: [
            { zoomMeetingId: zoomId },
            { jitsiRoomName: zoomId, platform: PlatformType.ZOOM },
          ],
          relations: ['participants'],
        });

        const startTime = new Date(zoomMeeting.start_time);
        const endTime = new Date(
          startTime.getTime() + (zoomMeeting.duration || 60) * 60 * 1000,
        );
        const title = zoomMeeting.topic || 'Réunion Zoom';
        const description = zoomMeeting.agenda || '';
        const jitsiRoomUrl = zoomMeeting.join_url || '';

        // 2. Fetch registrants / participants if possible
        let participants: User[] = [];
        const registrants =
          await this.zoomService.fetchMeetingRegistrants(zoomId);
        if (registrants && registrants.length > 0) {
          const emails = registrants.map((r: any) => r.email).filter(Boolean);
          if (emails.length > 0) {
            participants = await this.userRepository.find({
              where: { email: In(emails) },
            });
          }
        }

        if (!meeting) {
          // Create new meeting
          meeting = this.meetingRepository.create({
            title,
            description,
            startTime,
            endTime,
            status: MeetingStatus.SCHEDULED,
            platform: PlatformType.ZOOM,
            zoomMeetingId: zoomId,
            jitsiRoomName: zoomId, // Use zoom ID as room name
            jitsiRoomUrl,
            organizer: user,
            team: user.team,
            participants,
          });
          createdCount++;
        } else {
          // Update existing meeting
          meeting.title = title;
          meeting.description = description;
          meeting.startTime = startTime;
          meeting.endTime = endTime;
          meeting.jitsiRoomUrl = jitsiRoomUrl;
          meeting.zoomMeetingId = zoomId;
          meeting.jitsiRoomName = zoomId;

          // Merge or overwrite participants
          if (participants.length > 0) {
            meeting.participants = participants;
          }
          updatedCount++;
        }

        await this.meetingRepository.save(meeting);
      }

      return {
        created: createdCount,
        updated: updatedCount,
        totalFetched: zoomMeetings.length,
      };
    } catch (error) {
      this.logger.error(
        `Error during Zoom Calendar Sync: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
