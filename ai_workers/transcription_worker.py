import os
import sys
import json
import time
import tempfile
import requests
import whisper
import torch
import soundfile as sf
import numpy as np
import subprocess
from pyannote.audio import Pipeline
from redis import Redis
from minio import Minio
from dotenv import load_dotenv

sys.stdout.reconfigure(encoding='utf-8')
load_dotenv()

# --- Configuration & Connexions ---

redis_client = Redis(
    host=os.getenv('REDIS_HOST', 'localhost'),
    port=int(os.getenv('REDIS_PORT', '6379')),
    decode_responses=True
)

minio_client = Minio(
    f"{os.getenv('MINIO_ENDPOINT')}:{os.getenv('MINIO_PORT')}",
    access_key=os.getenv('MINIO_ACCESS_KEY'),
    secret_key=os.getenv('MINIO_SECRET_KEY'),
    secure=False
)

NESTJS_API_URL = os.getenv('NESTJS_API_URL')
HF_TOKEN = os.getenv('HF_TOKEN')

# --- Chargement des modèles ---

print("Loading Whisper model...")
model = whisper.load_model("small")
print("Whisper model loaded!")

print("Loading diarization pipeline...")
diarization_pipeline = Pipeline.from_pretrained(
    "pyannote/speaker-diarization-3.1",
    token=HF_TOKEN
)
print("Diarization pipeline loaded!")

# --- Fonctions Utilitaires ---

def convert_to_wav(input_path: str) -> str:
    """Convertit n'importe quel format audio/vidéo en WAV 16kHz Mono."""
    output_path = input_path.rsplit('.', 1)[0] + "_processed.wav"
    command = [
        "ffmpeg", "-i", input_path, 
        "-ar", "16000", 
        "-ac", "1",      
        "-y",           
        output_path
    ]
    try:
        subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as e:
        print(f"FFmpeg error: {e.stderr.decode()}")
        raise
    return output_path

def diarize(audio_path: str) -> list:
    """
    Fonction de diarisation (Version fonctionnelle initiale).
    Accède à l'attribut 'speaker_diarization' spécifique.
    """
    print("Running diarization...")
    
    waveform, sr = sf.read(audio_path)
    waveform_tensor = torch.tensor(waveform).float()
    
    if waveform_tensor.ndim == 1:
        waveform_tensor = waveform_tensor.unsqueeze(0)
    else:
        waveform_tensor = waveform_tensor.T

    diarization = diarization_pipeline({
        "waveform": waveform_tensor,
        "sample_rate": sr
    })
    
    segments = []
    # CORRECTION: Utilisation de .speaker_diarization comme dans votre code original
    for turn, _, speaker in diarization.speaker_diarization.itertracks(yield_label=True):
        segments.append({
            "start": round(turn.start, 2),
            "end": round(turn.end, 2),
            "speaker": speaker
        })

    print(f"Diarization done: {len(segments)} segments, speakers: {set(s['speaker'] for s in segments)}")
    return segments

def transcribe_segments(audio_path: str, diar_segments: list) -> str:
    """
    Transcrit SEGMENT PAR SEGMENT.
    Garantit l'alignement exact entre le speaker détecté et le texte.
    """
    print("Transcribing segments with Whisper...")
    
    waveform, sr = sf.read(audio_path)
    
    if waveform.dtype != np.float32:
        waveform = waveform.astype(np.float32)

    full_transcript = []

    for seg in diar_segments:
        start_sample = int(seg['start'] * sr)
        end_sample = int(seg['end'] * sr)
        
        if end_sample > len(waveform):
            end_sample = len(waveform)
        if start_sample >= end_sample:
            continue
            
        segment_audio = waveform[start_sample:end_sample]
        
        try:
            # On force le français pour la vitesse et la précision
            result = model.transcribe(segment_audio)
            text = result['text'].strip()
            
            if text:
                full_transcript.append(f"{seg['speaker']}: {text}")
        except Exception as e:
            print(f"Error transcribing segment {seg}: {e}")
            
    return "\n".join(full_transcript)

def process_transcription(job_data: dict):
    recording_id = job_data.get('recordingId')
    session_id = job_data.get('sessionId')
    
    # Gestion robuste de l'objectKey
    object_key = job_data.get('objectKey')
    if not object_key:
        # Stratégie de secours si objectKey est manquant
        print("Warning: objectKey missing in job data, guessing filename...")
        object_key = f"{session_id}.wav" # Adaptez l'extension par défaut si nécessaire

    print(f"Target MinIO Object: {object_key}")
    
    file_ext = os.path.splitext(object_key)[1].lower()
    if not file_ext:
        file_ext = ".wav" # Default extension

    tmp_input_path = os.path.join(tempfile.gettempdir(), f"{session_id}{file_ext}")
    tmp_wav_path = os.path.join(tempfile.gettempdir(), f"{session_id}_processed.wav")
    
    print(f"Processing transcription for recording: {recording_id}")
    
    try:
        # 1. Téléchargement
        if os.path.exists(tmp_input_path):
            os.unlink(tmp_input_path)
            
        minio_client.fget_object(
            os.getenv('MINIO_BUCKET'),
            object_key,
            tmp_input_path
        )
        print(f"Downloaded file: {tmp_input_path}")

        # 2. Conversion intelligente
        need_conversion = True
        try:
            info = sf.info(tmp_input_path)
            if info.format == 'WAV' and info.samplerate == 16000 and info.channels == 1:
                print("File is already WAV 16kHz Mono. Skipping conversion.")
                need_conversion = False
                tmp_wav_path = tmp_input_path 
        except Exception:
            pass

        if need_conversion:
            print(f"Converting to WAV: {tmp_wav_path}")
            tmp_wav_path = convert_to_wav(tmp_input_path)

        # 3. Diarisation (avec votre code original corrigé)
        diar_segments = diarize(tmp_wav_path)

        # 4. Transcription alignée
        transcript_lines = transcribe_segments(tmp_wav_path, diar_segments).split('\n')
        transcription = merge_consecutive_segments(transcript_lines)
        print(f"Transcription done (length: {len(transcription)})")
        
        # 5. Envoi à NestJS
        unique_speakers = list(set(s['speaker'] for s in diar_segments))
        
        response = requests.patch(
            f"{NESTJS_API_URL}/recordings/{recording_id}/transcription",
            json={
                'transcription': transcription, 
                'speakers': unique_speakers,
                'diarization': diar_segments,
            },
            headers={'Content-Type': 'application/json; charset=utf-8'},
            timeout=30
        )
        print(f"NestJS updated: {response.status_code}")
        
        # 6. Nettoyage
        if os.path.exists(tmp_input_path):
            os.unlink(tmp_input_path)
        if need_conversion and os.path.exists(tmp_wav_path):
            os.unlink(tmp_wav_path)
        
    except Exception as e:
        print(f"Error processing transcription: {e}")
        # Nettoyage d'urgence
        if 'tmp_input_path' in locals() and os.path.exists(tmp_input_path):
            try: os.unlink(tmp_input_path)
            except: pass
        if 'tmp_wav_path' in locals() and os.path.exists(tmp_wav_path):
            try: os.unlink(tmp_wav_path)
            except: pass
        raise

def merge_consecutive_segments(transcript_lines: list) -> str:
    """Fusionne les lignes consécutives du même speaker"""
    if not transcript_lines:
        return ""
    
    merged = []
    current_speaker = None
    current_text = []
    
    for line in transcript_lines:
        if ':' not in line:
            continue
        speaker, text = line.split(':', 1)
        speaker = speaker.strip()
        text = text.strip()
        
        if speaker == current_speaker:
            current_text.append(text)
        else:
            if current_speaker is not None:
                merged.append(f"{current_speaker}: {' '.join(current_text)}")
            current_speaker = speaker
            current_text = [text]
    
    if current_speaker is not None:
        merged.append(f"{current_speaker}: {' '.join(current_text)}")
    
    return "\n".join(merged)
def main():
    print("Transcription worker started, waiting for jobs...")
    
    while True:
        try:
            job = redis_client.blpop('bull:transcription:wait', timeout=5)
            
            if job:
                _, job_id = job
                print(f"Got job ID: {job_id}")
                
                job_data_raw = redis_client.hget(f'bull:transcription:{job_id}', 'data')
                
                if job_data_raw:
                    job_data = json.loads(job_data_raw)
                    process_transcription(job_data)
                    
        except KeyboardInterrupt:
            print("Worker stopped")
            break
        except Exception as e:
            print(f"Worker error: {e}")
            time.sleep(2)

if __name__ == '__main__':
    main()