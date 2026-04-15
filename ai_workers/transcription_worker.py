import os
import sys
import json
import time
import tempfile
import requests
#import whisper
import torch
import soundfile as sf
import numpy as np
import subprocess
from faster_whisper import WhisperModel
from pyannote.audio import Pipeline
from redis import Redis
from minio import Minio
from dotenv import load_dotenv
#import torchaudio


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

# --- Chargement des modèles optimisés pour CPU ---
print("Loading Faster-Whisper model (INT8 quantization for CPU)...")
# 'int8' permet de diviser la consommation RAM par 2 et d'accélérer le CPU
model = WhisperModel("small", device="cpu", compute_type="int8")

print("Loading diarization pipeline...")
diarization_pipeline = Pipeline.from_pretrained(
    "pyannote/speaker-diarization-3.1",
    token=HF_TOKEN
)
print("Diarization pipeline loaded!")
# On force le pipeline sur CPU
diarization_pipeline.to(torch.device("cpu"))

# --- Fonctions Utilitaires ---

def convert_audio_optimized(input_path: str, output_path: str):
    """Extraction audio ultra-rapide sans flux vidéo et rééchantillonnage natif."""
    command = [
        "ffmpeg", "-i", input_path,
        "-vn",              # Ignore la vidéo (gain de CPU énorme)
        "-ac", "1",         # Mono (obligatoire pour diarisation)
        "-ar", "16000",     # 16kHz (format natif Whisper)
        "-acodec", "pcm_s16le",
        "-y", output_path
    ]
    subprocess.run(command, check=True, capture_output=True)
    return output_path

import soundfile as sf
import torch

def run_diarization(audio_path: str):
    print("Diarization started (Soundfile Loading Mode)...")
    
    # 1. Chargement
    data, samplerate = sf.read(audio_path)
    tensor_data = torch.from_numpy(data).float()
    if tensor_data.ndim == 1:
        tensor_data = tensor_data.unsqueeze(0)
    else:
        tensor_data = tensor_data.transpose(0, 1)

    audio_preloaded = {"waveform": tensor_data, "sample_rate": samplerate}
    
    # 2. Inférence
    res = diarization_pipeline(audio_preloaded)
    
    # 3. Accès aux segments (Gestion de DiarizeOutput)
    segments = []
    
    # On vérifie où se cachent les données d'annotation
    # Dans DiarizeOutput, c'est souvent dans l'attribut .annotations ou directement itérable
    annotation = res
    if hasattr(res, 'speaker_diarization'):
        annotation = res.speaker_diarization
    elif hasattr(res, 'annotations'):
        annotation = res.annotations

    # On parcourt les pistes
    for turn, _, speaker in annotation.itertracks(yield_label=True):
        segments.append({
            "start": round(turn.start, 2),
            "end": round(turn.end, 2),
            "speaker": speaker
        })
    
    print(f"Diarization finished: {len(segments)} segments.")
    return segments

def transcribe_with_diarization(audio_path: str, segments: list):
    """
    Transcription optimisée : On utilise les segments pour guider Whisper.
    """
    print("Transcription starting...")
    audio, sr = sf.read(audio_path, dtype='float32')
    
    # Si soundfile a chargé en stéréo, on prend juste le premier canal
    if len(audio.shape) > 1:
        audio = audio[:, 0]
    full_transcript = []

    for seg in segments:
        start_idx = int(seg['start'] * 16000)
        end_idx = int(seg['end'] * 16000)
        chunk = audio[start_idx:end_idx]

        if len(chunk) < 1600: # Trop court pour être traité
            continue

        # Utilisation du modèle faster-whisper sur le chunk
        # beam_size=1 pour la vitesse max sur CPU (5 pour plus de qualité)
        whisper_segments, _ = model.transcribe(chunk, beam_size=1)
        
        text = " ".join([s.text for s in whisper_segments]).strip()
        if text:
            full_transcript.append(f"{seg['speaker']}: {text}")

    return "\n".join(full_transcript)



def merge_consecutive_speakers(transcript: str):
    """Nettoie le texte pour éviter les répétitions de noms."""
    lines = transcript.split('\n')
    if not lines: return ""
    
    merged = []
    last_speaker = None
    current_text = []

    for line in lines:
        if ": " not in line: continue
        speaker, text = line.split(": ", 1)
        
        if speaker == last_speaker:
            current_text.append(text)
        else:
            if last_speaker:
                merged.append(f"{last_speaker}: {' '.join(current_text)}")
            last_speaker = speaker
            current_text = [text]
            
    if last_speaker:
        merged.append(f"{last_speaker}: {' '.join(current_text)}")
        
    return "\n".join(merged)

def process_job(job_data):
    recording_id = job_data.get('recordingId')
    object_key = job_data.get('objectKey')
    
    with tempfile.TemporaryDirectory() as tmp_dir:
        input_file = os.path.join(tmp_dir, "input_raw")
        # On définit explicitement le chemin ici
        processed_wav = os.path.join(tmp_dir, "audio_16k.wav")

        print(f"--- Starting Task: {recording_id} ---")
        
        # 1. Download depuis MinIO
        minio_client.fget_object(os.getenv('MINIO_BUCKET'), object_key, input_file)
        
        # 2. Conversion (Extraction Audio)
        # On passe processed_wav en argument pour qu'il soit créé à cet endroit
        convert_audio_optimized(input_file, processed_wav)
        
        # 3. Diarisation (Qui parle quand ?)
        diar_segments = run_diarization(processed_wav)
        
        # 4. Transcription Globale Optimisée (Plus précise et plus rapide)
        print("Faster-Whisper: Global transcription starting...")
        # vad_filter=True permet de sauter les silences et de gagner du temps
        whisper_segments, info = model.transcribe(
            processed_wav, 
            beam_size=3,
            word_timestamps=True,
            vad_filter=True
        )

        # 5. Alignement des segments Whisper avec les Speakers de Pyannote
        full_transcript = []
        for w_seg in whisper_segments:
            # On prend le milieu du segment pour identifier le speaker
            mid_time = (w_seg.start + w_seg.end) / 2
            speaker = "Inconnu"
            
            for d_seg in diar_segments:
                if d_seg['start'] <= mid_time <= d_seg['end']:
                    speaker = d_seg['speaker']
                    break
            
            full_transcript.append(f"{speaker}: {w_seg.text.strip()}")

        # 6. Fusion des répliques consécutives
        final_text = merge_consecutive_speakers("\n".join(full_transcript))
        print(f"Transcription done (length: {len(final_text)})")
        
        # 7. Envoi à NestJS
        unique_speakers = list(set(s['speaker'] for s in diar_segments))
        response = requests.patch(
            f"{NESTJS_API_URL}/recordings/{recording_id}/transcription",
            json={
                'transcription': final_text,
                'speakers': unique_speakers,
                'diarization': diar_segments,
            },
            timeout=30
        )
        print(f"NestJS updated: {response.status_code}")

def main():
    print("Worker Ready (CPU Optimized)")
    while True:
        try:
            job = redis_client.blpop('bull:transcription:wait', timeout=5)
            if job:
                _, job_id = job
                job_data_raw = redis_client.hget(f'bull:transcription:{job_id}', 'data')
                if job_data_raw:
                    process_job(json.loads(job_data_raw))
        except Exception as e:
            print(f"Error: {e}")
            time.sleep(2)

if __name__ == '__main__':
    main()