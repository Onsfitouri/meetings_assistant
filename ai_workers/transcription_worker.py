import os
import sys
import json
import re
import time
import tempfile
import requests
import shutil
from pathlib import Path
from mistralai.client import Mistral
from redis import Redis
from minio import Minio
from dotenv import load_dotenv

sys.stdout.reconfigure(encoding='utf-8')
load_dotenv()
root_env = Path(__file__).resolve().parent.parent / '.env'
if root_env.is_file():
    from dotenv import dotenv_values
    root_values = dotenv_values(root_env)
    if root_values.get('MISTRAL_API_KEY'):
        os.environ['MISTRAL_API_KEY'] = root_values['MISTRAL_API_KEY']

# Compteur de jobs uniques pour Redis
_job_counter = 0

# --- Configuration & Connexions ---

redis_client = Redis(
    host=os.getenv('REDIS_HOST', 'localhost'),
    port=int(os.getenv('REDIS_PORT', '6379')),
    socket_timeout=None,
    socket_connect_timeout=5,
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
CONSOLIDATE_SPEAKERS = os.getenv('MISTRAL_CONSOLIDATE_SPEAKERS', 'false').lower() == 'true'
NAME_SPEAKERS = os.getenv('MISTRAL_SPEAKER_NAMING_ENABLED', 'true').lower() == 'true'

if not MISTRAL_API_KEY:
    print("CRITICAL: MISTRAL_API_KEY is not set!")
    sys.exit(1)

mistral_client = Mistral(
    api_key=MISTRAL_API_KEY,
    timeout_ms=1800000 # 1 800 000 ms = 30 minutes (pour fichiers volumineux)
)

import subprocess

def consolidate_speakers(segments):
    """Utilise Mistral Large pour fusionner les locuteurs qui sont en réalité la même personne."""
    if not segments:
        return {}

    # On prend un échantillon (max 120 segments) pour l'analyse
    sample_text = "\n".join([f"[{s['speaker']}]: {s['text']}" for s in segments[:120]])
    
    prompt = f"""
    Analyse cette transcription de réunion. Il peut s'agir d'une réunion multilingue (ex: Anglais et Arabe alternés).
    Identifie si plusieurs identifiants de locuteurs (speaker_1, speaker_2, etc.) appartiennent en réalité à la même personne.
    ATTENTION CRITIQUE : Il est très fréquent que l'algorithme audio crée un "nouveau" locuteur lorsqu'une personne change de langue (passe de l'anglais à l'arabe par exemple).
    Base-toi sur le contexte, les noms cités, le flux de la conversation et les traductions pour fusionner ces voix.

    Transcription :
    {sample_text}

    Réponds UNIQUEMENT avec un dictionnaire JSON de mapping au format : {{"speaker_doublon": "speaker_principal"}}.
    Exemple : {{"speaker_4": "speaker_3"}} signifie que speaker_4 est la même personne que speaker_3.
    Si aucune fusion n'est nécessaire, réponds {{}}.
    """

    try:
        response = mistral_client.chat.complete(
            model=os.getenv('MISTRAL_LLM_MODEL', 'ministral-8b-latest'),
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"}
        )
        mapping = json.loads(response.choices[0].message.content)
        if mapping:
            print(f"Intelligence Artificielle : Fusion des locuteurs détectée : {mapping}")
        return mapping
    except Exception as e:
        print(f"Note: Échec de la consolidation intelligente (pas grave) : {e}")
        return {}

def identify_speaker_names(segments):
    """Map speaker IDs only when that speaker explicitly introduces themself."""
    speaker_samples = {}
    for segment in segments:
        speaker = segment.get('speaker')
        text = segment.get('text', '').strip()
        if speaker and text:
            samples = speaker_samples.setdefault(speaker, [])
            if len(samples) < 5:
                samples.append(text)

    if not speaker_samples:
        return {}

    sample_text = "\n".join(
        f"[{speaker}]: {text}"
        for speaker, texts in speaker_samples.items()
        for text in texts
    )
    prompt = f"""
    Identifie les locuteurs qui donnent explicitement leur propre nom dans leurs
    propres paroles (exemples : « je m'appelle Nadia », « my name is Nadia »,
    ou « اسمي نادية »). N'utilise pas un nom cité par un autre locuteur ou déduit
    du contexte. Pour chaque nom, renvoie une citation exacte d'un segment de ce
    même locuteur qui établit explicitement son identité.

    Segments :
    {sample_text}

    Réponds uniquement avec un objet JSON au format
    {{"speaker_1": {{"name": "Nadia Benali", "evidence": "Je m'appelle Nadia Benali"}}}}.
    Réponds {{}} si aucun nom n'est établi avec certitude.
    """

    try:
        response = mistral_client.chat.complete(
            model=os.getenv('MISTRAL_LLM_MODEL', 'ministral-8b-latest'),
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"}
        )
        proposed_names = json.loads(response.choices[0].message.content)
        if not isinstance(proposed_names, dict):
            return {}

        self_introduction = re.compile(
            r"\b(?:je\s+m['’]appelle|mon\s+nom\s+est|moi\s*,?\s*c['’]est|"
            r"my\s+name\s+is|i\s+am|i['’]m)\b|(?:اسمي|أنا\s+اسمي)",
            re.IGNORECASE,
        )
        names = {}
        for speaker, candidate in proposed_names.items():
            if speaker not in speaker_samples or not isinstance(candidate, dict):
                continue
            name = candidate.get('name')
            evidence = candidate.get('evidence')
            if not isinstance(name, str) or not isinstance(evidence, str):
                continue
            name = name.strip()
            evidence = evidence.strip()
            source_text = speaker_samples[speaker]
            if not any(evidence.casefold() in text.casefold() for text in source_text):
                continue
            normalized_evidence = re.sub(r'[^\w\s]', ' ', evidence.casefold())
            normalized_evidence = re.sub(r'\s+', ' ', normalized_evidence).strip()
            normalized_name = re.sub(r'[^\w\s]', ' ', name.casefold()).strip()
            if (
                name
                and len(name) <= 100
                and name.casefold() != speaker.casefold()
                and self_introduction.search(evidence)
                and normalized_name
                and f" {normalized_name} " in f" {normalized_evidence} "
            ):
                names[speaker] = name
        return names
    except Exception as e:
        print(f"Note: Impossible d'identifier les noms des locuteurs : {e}")
        return {}

def convert_audio_for_mistral(input_path: str, output_path: str):
    """Compresse l'audio pour accélérer l'upload vers Mistral."""
    print(f"Compressing audio...")
    ffmpeg_path = shutil.which("ffmpeg")
    if not ffmpeg_path:
        winget_ffmpeg = os.path.join(
            os.getenv("LOCALAPPDATA", ""),
            "Microsoft",
            "WinGet",
            "Packages",
            "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe",
            "ffmpeg-9.0.1-full_build",
            "bin",
            "ffmpeg.exe",
        )
        if os.path.isfile(winget_ffmpeg):
            ffmpeg_path = winget_ffmpeg
    if not ffmpeg_path:
        raise FileNotFoundError(
            "ffmpeg.exe introuvable. Ajoutez FFmpeg au PATH ou installez Gyan.FFmpeg."
        )

    command = [
        ffmpeg_path, "-i", input_path,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        "-ab", "128k", # Bitrate réduit pour fichiers volumineux
        "-af", "afftdn=nf=-25", # Filtre de réduction de bruit (Audio Fast Fourier Transform Denoise)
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
            # Conversion / Compression (optionnelle)
            try:
                convert_audio_for_mistral(input_file, processed_file)
                input_file = processed_file # On utilise le fichier compressé pour la suite
            except Exception as conv_err:
                print(f"Note: Compression audio ignorée ({conv_err}). Envoi du fichier audio original à Mistral...")
        except Exception as e:
            print(f"File Processing Error: {e}")
            return

        # 2. Transcription & Diarisation via Mistral API (avec retry)
        file_size_mb = os.path.getsize(input_file) / (1024 * 1024)
        print(f"File size: {file_size_mb:.2f} MB")
        print(f"Sending file to Mistral API ({TRANSCRIPTION_MODEL})...")
        
        max_retries = 3
        retry_delay = 5  # secondes
        response = None
        
        for attempt in range(max_retries):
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
                    break  # Succès, sortir de la boucle
            except Exception as e:
                error_msg = str(e)
                print(f"Mistral API Error (attempt {attempt + 1}/{max_retries}): {error_msg}")
                if attempt < max_retries - 1:
                    wait_time = retry_delay * (2 ** attempt)  # Backoff exponentiel: 5s, 10s, 20s
                    print(f"Retrying in {wait_time} seconds...")
                    time.sleep(wait_time)
                else:
                    print(f"All {max_retries} attempts failed. Aborting.")
                    return
        
        if response is None:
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

        raw_speakers = list(dict.fromkeys(s['speaker'] for s in raw_segments))
        print(f"Voxtral detected {len(raw_speakers)} speakers: {raw_speakers}")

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

        # Preserve short speech turns; attendee lists are not reliable audio speaker labels.
        final_segments = enriched_segments
        print(f"Speakers after segment merging: {len(set(s['speaker'] for s in final_segments))}")

        # Text-only identity guesses can merge distinct voices, so keep them opt-in.
        if CONSOLIDATE_SPEAKERS:
            speaker_mapping = consolidate_speakers(final_segments)
            if speaker_mapping:
                for s in final_segments:
                    if s['speaker'] in speaker_mapping:
                        s['speaker'] = speaker_mapping[s['speaker']]

        if NAME_SPEAKERS:
            speaker_names = identify_speaker_names(final_segments)
            if speaker_names:
                for s in final_segments:
                    s['speaker'] = speaker_names.get(s['speaker'], s['speaker'])
                print(f"Speaker names identified from explicit introductions: {speaker_names}")

        # On recalcule les locuteurs uniques après consolidation
        unique_speakers = list(dict.fromkeys(s['speaker'] for s in final_segments))
        
        final_text = "\n".join([f"[{s['speaker']}]: {s['text']}" for s in final_segments])
        
        print(f"Transcription done. Final Speakers: {len(unique_speakers)} (Consolidated via LLM)")
        
        # 4. Envoi à NestJS
        try:
            response_nestjs = requests.patch(
                f"{NESTJS_API_URL}/recordings/{recording_id}/transcription",
                json={
                    'transcription': final_text,
                    'speakers': unique_speakers,
                    'diarization': final_segments, # On envoie la version consolidée !
                },
                timeout=30
            )
            print(f"NestJS updated: {response_nestjs.status_code}")
        except Exception as e:
            print(f"NestJS Update Error: {e}")

        # ── Déclencher le scoring transcription + diarisation ────────────
        try:
            duration = job_data.get('duration')  # si disponible dans le job
            publish_scoring_job({
                'type': 'transcription',
                'recordingId': recording_id,
                'transcription': final_text,
                'speakers': unique_speakers,
                'diarization': final_segments,
                'duration': duration,
            })
            print(f"Scoring job queued for transcription: {recording_id}")
        except Exception as score_err:
            print(f"Warning: Could not queue transcription scoring job: {score_err}")

def publish_scoring_job(data: dict):
    """Publie un job dans la queue Redis du scoring worker."""
    global _job_counter
    _job_counter += 1
    job_id = f"tr-{int(time.time())}-{_job_counter}"
    redis_client.hset(f'bull:scoring:{job_id}', 'data', json.dumps(data))
    redis_client.rpush('bull:scoring:wait', job_id)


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