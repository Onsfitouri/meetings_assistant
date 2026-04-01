import { Controller, Get, Param, Patch, Body, UseGuards } from '@nestjs/common';
import { RecordingsService } from './recordings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles} from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../users/role.enum';

@Controller('recordings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RecordingsController {
  constructor(private readonly recordingsService: RecordingsService) { }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.HR_EMPLOYEE, UserRole.TECHNICAL_EMPLOYEE)
  findAll() {
    return this.recordingsService.findAll();
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.HR_EMPLOYEE, UserRole.TECHNICAL_EMPLOYEE)
  findOne(@Param('id') id: string) {
    return this.recordingsService.findOne(id);
  }

  @Patch(':id/transcription')
  updateTranscription(
    @Param('id') id: string,
    @Body() body: { transcription: string; speakers?: string[]; diarization?: any[] },
  ) {
    console.log('Received transcription:', JSON.stringify(body.transcription));
    return this.recordingsService.updateTranscription(id, body.transcription, body.speakers, body.diarization);
  } 

  @Patch(':id/summary')
  updateSummary(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.recordingsService.updateSummary(id, body);
  }

  @Patch(':id/semantic')
  updateSemantic(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.recordingsService.updateSemantic(id, body);
  }

}
