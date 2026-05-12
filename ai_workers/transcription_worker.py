import os
import sys
import json
import time
import tempfile
import requests
from mistralai.client import Mistral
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
MISTRAL_API_KEY = os.getenv('MISTRAL_API_KEY')
TRANSCRIPTION_MODEL = os.getenv('MISTRAL_TRANSCRIPTION_MODEL', 'voxtral-mini-latest')

if not MISTRAL_API_KEY:
    print("CRITICAL: MISTRAL_API_KEY is not set!")
    sys.exit(1)

mistral_client = Mistral(
    api_key=MISTRAL_API_KEY,
    timeout_ms=600000 # 600 000 ms = 10 minutes
)

import subprocess

def convert_audio_for_mistral(input_path: str, output_path: str):
    """Compresse l'audio pour accélérer l'upload vers Mistral."""
    print(f"Compressing audio...")
    command = [
        "ffmpeg", "-i", input_path,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        "-ab", "128k", # Qualité augmentée pour aider la diarisation
        "-f", "mp3",
        "-y", output_path
    ]
    subprocess.run(command, check=True, capture_output=True)
    return output_path

def process_job(job_data):
    recording_id = job_data.get('recordingId')
    object_key = job_data.get('objectKey')
    
    with tempfile.TemporaryDirectory() as tmp_dir:
        input_file = os.path.join(tmp_dir, "input_raw")
        processed_file = os.path.join(tmp_dir, "processed.mp3")

        print(f"--- Starting Task (Mistral Voxtral): {recording_id} ---")
        
        # 1. Download depuis MinIO
        try:
            minio_client.fget_object(os.getenv('MINIO_BUCKET'), object_key, input_file)
            # Conversion / Compression
            convert_audio_for_mistral(input_file, processed_file)
            input_file = processed_file # On utilise le fichier compressé pour la suite
        except Exception as e:
            print(f"File Processing Error: {e}")
            return

        # 2. Transcription & Diarisation via Mistral API
        file_size_mb = os.path.getsize(input_file) / (1024 * 1024)
        print(f"File size: {file_size_mb:.2f} MB")
        print(f"Sending file to Mistral API ({TRANSCRIPTION_MODEL})...")
        
        try:
            with open(input_file, "rb") as f:
                file_content = f.read()
                start_time = time.time()
                response = mistral_client.audio.transcriptions.complete(
                    model=TRANSCRIPTION_MODEL,
                    file={
                        "file_name": os.path.basename(object_key),
                        "content": file_content,
                    },
                    diarize=True,
                    timestamp_granularities=['segment']
                )
                end_time = time.time()
                print(f"Mistral API responded in {end_time - start_time:.2f}s")
        except Exception as e:
            print(f"Mistral API Error: {e}")
            return

        # 3. Parsing et FUSION des résultats
        raw_segments = []
        if hasattr(response, 'segments') and response.segments:
            for seg in response.segments:
                speaker = getattr(seg, 'speaker', None) or getattr(seg, 'speaker_id', 'UNKNOWN')
                text = getattr(seg, 'text', '').strip()
                if text:
                    raw_segments.append({
                        "start": round(getattr(seg, 'start', 0), 2),
                        "end": round(getattr(seg, 'end', 0), 2),
                        "speaker": speaker,
                        "text": text
                    })

        enriched_segments = []
        if raw_segments:
            current_seg = raw_segments[0].copy()
            
            for next_seg in raw_segments[1:]:
                # Fusion si même speaker ET écart < 3 secondes
                if next_seg['speaker'] == current_seg['speaker'] and (next_seg['start'] - current_seg['end'] < 3.0):
                    current_seg['text'] += " " + next_seg['text']
                    current_seg['end'] = next_seg['end']
                else:
                    # Nouveau speaker ou longue pause
                    enriched_segments.append(current_seg)
                    current_seg = next_seg.copy()
            
            enriched_segments.append(current_seg) # Dernier segment

        # 4. FILTRAGE des locuteurs fantômes (moins de 2s de parole totale)
        speaker_durations = {}
        for s in enriched_segments:
            d = s['end'] - s['start']
            speaker_durations[s['speaker']] = speaker_durations.get(s['speaker'], 0) + d
        
        # On ne garde que les participants qui ont parlé au moins 2 secondes
        valid_speakers = {sp for sp, dur in speaker_durations.items() if dur >= 2.0}
        
        final_segments = []
        for s in enriched_segments:
            if s['speaker'] not in valid_speakers:
                # Si le locuteur est "invalide", on tente de le rattacher au précédent
                if final_segments:
                    final_segments[-1]['text'] += " " + s['text']
                    final_segments[-1]['end'] = s['end']
                else:
                    # Si c'est le tout premier segment, on le garde mais il sera marqué
                    s['speaker'] = "Inconnu"
                    final_segments.append(s)
            else:
                final_segments.append(s)

        # On recalcule les locuteurs uniques basés sur le filtrage
        unique_speakers = list(valid_speakers)
        if "Inconnu" in [s['speaker'] for s in final_segments] and "Inconnu" not in unique_speakers:
            unique_speakers.append("Inconnu")
        
        final_text = "\n".join([f"[{s['speaker']}]: {s['text']}" for s in final_segments])
        
        print(f"Transcription done. Speakers: {len(unique_speakers)} (Filtered from {len(speaker_durations)})")
        
        # 4. Envoi à NestJS
        try:
            response_nestjs = requests.patch(
                f"{NESTJS_API_URL}/recordings/{recording_id}/transcription",
                json={
                    'transcription': final_text,
                    'speakers': unique_speakers,
                    'diarization': enriched_segments,
                },
                timeout=30
            )
            print(f"NestJS updated: {response_nestjs.status_code}")
        except Exception as e:
            print(f"NestJS Update Error: {e}")

def main():
    print(f"Worker Ready (Mistral AI - {TRANSCRIPTION_MODEL})")
    while True:
        try:
            job = redis_client.blpop('bull:transcription:wait', timeout=5)
            if job:
                _, job_id = job
                job_data_raw = redis_client.hget(f'bull:transcription:{job_id}', 'data')
                if job_data_raw:
                    process_job(json.loads(job_data_raw))
        except Exception as e:
            print(f"Worker loop error: {e}")
            time.sleep(2)

if __name__ == '__main__':
    main()