import { Controller, Get, Param, Patch, Body, UseGuards } from '@nestjs/common';
import { RecordingsService } from './recordings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles} from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../users/role.enum';

@Controller('recordings')
//@UseGuards(JwtAuthGuard, RolesGuard)
export class RecordingsController {
  constructor(private readonly recordingsService: RecordingsService) { }
  
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE, UserRole.TEAM_LEAD)
  @Get()
  findAll() {
    return this.recordingsService.findAll();
  }
  
  @UseGuards(JwtAuthGuard, RolesGuard) // On applique la protection ici
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE, UserRole.TEAM_LEAD)
  @Get(':id')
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
