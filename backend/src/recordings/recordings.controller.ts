import {
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Body,
  UseGuards,
  NotFoundException,
  Req,
  Query,
} from '@nestjs/common';
import { Throttle, SkipThrottle } from '@nestjs/throttler';
import { RecordingsService } from './recordings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../users/role.enum';
import { MinioService } from '../minio/minio.service';
import { PaginationDto } from '../common/dto/pagination.dto';

@Controller('recordings')
//@UseGuards(JwtAuthGuard, RolesGuard)
export class RecordingsController {
  constructor(
    private readonly recordingsService: RecordingsService,
    private readonly minioService: MinioService,
  ) {}

  @Get()
  findAll(@Req() req, @Query() pagination: PaginationDto) {
    return this.recordingsService.findAll(req.user, pagination);
  }

  @Get('search')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE, UserRole.TEAM_LEAD)
  search(@Query('q') q: string, @Req() req) {
    return this.recordingsService.search(q, req.user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard) // On applique la protection ici
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE, UserRole.TEAM_LEAD)
  @Get(':id')
  findOne(@Param('id') id: string, @Req() req) {
    return this.recordingsService.findOne(id, req.user);
  }

  @SkipThrottle() // endpoint interne appelé par le worker Python, pas le navigateur
  @Patch(':id/transcription')
  updateTranscription(
    @Param('id') id: string,
    @Body()
    body: { transcription: string; speakers?: string[]; diarization?: any[] },
  ) {
    console.log('Received transcription:', JSON.stringify(body.transcription));
    return this.recordingsService.updateTranscription(
      id,
      body.transcription,
      body.speakers,
      body.diarization,
    );
  }

  @Patch(':id/summary')
  updateSummary(@Param('id') id: string, @Body() body: any) {
    return this.recordingsService.updateSummary(id, body);
  }

  @Patch(':id/semantic')
  updateSemantic(@Param('id') id: string, @Body() body: any) {
    return this.recordingsService.updateSemantic(id, body);
  }

  @Patch('segments/:segmentId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE, UserRole.TEAM_LEAD)
  updateSegment(
    @Param('segmentId') segmentId: string,
    @Body('text') text: string,
    @Req() req,
  ) {
    return this.recordingsService.updateSegment(segmentId, text, req.user);
  }

  @Get(':id/stream')
  @UseGuards(JwtAuthGuard)
  async getStreamUrl(@Param('id') id: string, @Req() req) {
    const recording = await this.recordingsService.findOne(id, req.user);
    if (!recording || !recording.minioUrl) {
      throw new NotFoundException('Enregistrement non trouvé');
    }

    // Récupérer le nom du fichier (objectName)
    const objectName = this.minioService.extractObjectNameFromUrl(
      recording.minioUrl,
    );

    // Générer l'URL signée
    const presignedUrl = await this.minioService.getPresignedUrl(objectName);

    return { url: presignedUrl };
  }

  @Post(':id/regenerate')
  @UseGuards(JwtAuthGuard)
  regenerateAnalysis(@Param('id') id: string, @Req() req) {
    return this.recordingsService.regenerateAnalysis(id, req.user);
  }

  @Patch(':id/rename-speaker')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE, UserRole.TEAM_LEAD)
  renameSpeaker(
    @Param('id') id: string,
    @Body('oldName') oldName: string,
    @Body('newName') newName: string,
    @Req() req,
  ) {
    return this.recordingsService.renameSpeaker(id, oldName, newName, req.user);
  }
}
