import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Recording, RecordingStatus } from './recording.entity';
import { Meeting } from '../meetings/meeting.entity';
import { MeetingStatus } from '../meetings/meeting.entity';

@Injectable()
export class RecordingsService {
    private readonly logger = new Logger(RecordingsService.name);
    constructor(
        @InjectRepository(Recording)
        private recordingRepository: Repository<Recording>,

        @InjectQueue('transcription')
        private transcriptionQueue: Queue,

        @InjectQueue('summary')
        private summaryQueue: Queue,

        @InjectQueue('semantic')
        private semanticQueue: Queue,
    ) { }

    async createFromWebhook(sessionId: string, minioUrl: string, objectKey: string,meetingId?: string): Promise<Recording> {
        // Sauvegarder en base
        const recording = this.recordingRepository.create({
            sessionId,
            minioUrl,
            status: RecordingStatus.UPLOADED,
            meeting: meetingId ? { id: meetingId } : undefined
        });
        await this.recordingRepository.save(recording);

        // Publier dans la queue transcription
        try {
            await this.transcriptionQueue.add('transcribe', {
                recordingId: recording.id,
                sessionId,
                minioUrl,
                objectKey,
            });
            this.logger.log(`Recording ${recording.id} queued for transcription`);
        } catch (err) {
            this.logger.warn(`Redis unavailable – transcription job not queued: ${err.message}`);
        }

        return recording;
    }

    async updateStatus(id: string, status: RecordingStatus): Promise<void> {
        await this.recordingRepository.update(id, { status });
    }

    async updateTranscription(id: string, transcription: string, speakers?: string[], diarization?: any[]): Promise<void> {
        await this.recordingRepository.update(id, {
            transcription,
            speakers: speakers ? JSON.stringify(speakers) : undefined,
            diarization: diarization ? JSON.stringify(diarization) : undefined,
            status: RecordingStatus.TRANSCRIBED,
        });

        // Publier dans la queue summary
        try {
            await this.summaryQueue.add('summarize', { recordingId: id, transcription });
            await this.semanticQueue.add('analyze', { recordingId: id, transcription });
        } catch (err) {
            this.logger.warn(`Redis unavailable – summary/semantic jobs not queued: ${err.message}`);
        }
    }

    async findAll(): Promise<Recording[]> {
        return this.recordingRepository.find();
    }

    async findOne(id: string): Promise<Recording> {
        const recording = await this.recordingRepository.findOne({ where: { id } });
        if (!recording) {
            throw new NotFoundException(`Recording #${id} not found`);
        }
        return recording; // ✅ guaranteed to be Recording here
    }

    async updateSummary(id: string, summary: any): Promise<void> {
        await this.recordingRepository.update(id, {
            summary: JSON.stringify(summary),
            status: RecordingStatus.COMPLETED,
        });

        console.log(`Summary saved for recording: ${id}`);
        // On récupère l'enregistrement pour trouver l'ID de la réunion liée
        const recording = await this.recordingRepository.findOne({ 
            where: { id },
            relations: ['meeting'] // On charge la relation
        });

        if (recording?.meeting) {
            // On récupère un repository pour la Meeting (sans injecter tout le service pour éviter les boucles)
            const meetingRepo = this.recordingRepository.manager.getRepository(Meeting);
            
            await meetingRepo.update(recording.meeting.id, { 
            status: MeetingStatus.PROCESSED 
            });
            
            this.logger.log(`Meeting ${recording.meeting.id} status updated to PROCESSED`);
        }
    }

    async updateSemantic(id: string, semantic: any): Promise<void> {
        await this.recordingRepository.update(id, {
            semanticAnalysis: JSON.stringify(semantic),
        });

        console.log(`Semantic analysis saved for recording: ${id}`);
    }

}
