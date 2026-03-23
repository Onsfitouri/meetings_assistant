import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Recording, RecordingStatus } from './recording.entity';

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

    async createFromWebhook(sessionId: string, minioUrl: string): Promise<Recording> {
        // Sauvegarder en base
        const recording = this.recordingRepository.create({
            sessionId,
            minioUrl,
            status: RecordingStatus.UPLOADED,
        });
        await this.recordingRepository.save(recording);

        // Publier dans la queue transcription
        try {
            await this.transcriptionQueue.add('transcribe', {
                recordingId: recording.id,
                sessionId,
                minioUrl,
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

    async updateTranscription(id: string, transcription: string): Promise<void> {
        await this.recordingRepository.update(id, {
            transcription,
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

}
