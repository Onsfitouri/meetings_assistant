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
    if root_values.get('GROQ_API_KEY'):
        os.environ['GROQ_API_KEY'] = root_values['GROQ_API_KEY']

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
GROQ_API_KEY = os.getenv('GROQ_API_KEY')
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

groq_client = None
if GROQ_API_KEY:
    try:
        from groq import Groq
        groq_client = Groq(api_key=GROQ_API_KEY)
    except Exception as e:
        print(f"Warning: Groq client init failed: {e}")

import subprocess


def _call_mistral_with_retry(model, messages, max_retries=3, **kwargs):
    """Appelle Mistral chat.complete avec retry automatique sur les erreurs 429."""
    for attempt in range(max_retries):
        try:
            return mistral_client.chat.complete(
                model=model,
                messages=messages,
                **kwargs
            )
        except Exception as e:
            error_str = str(e)
            is_rate_limit = '429' in error_str or 'rate_limit' in error_str.lower()
            if is_rate_limit and attempt < max_retries - 1:
                wait_time = 15 * (attempt + 1)
                print(f"  ⏳ Rate limit Mistral (429) — attente de {wait_time}s avant retry ({attempt + 1}/{max_retries})...")
                time.sleep(wait_time)
            else:
                raise


def _call_llm_json(prompt: str, system_prompt: str = None) -> dict:
    """Appelle un LLM pour obtenir un objet JSON valide.
    Utilise Groq en priorité (instantané <2s, quota séparé de Voxtral).
    Bascule automatiquement sur Mistral si Groq est indisponible.
    """
    if system_prompt is None:
        system_prompt = (
            "Tu es un expert en analyse linguistique et diarisation de réunions. "
            "Tu réponds UNIQUEMENT en format JSON valide, sans texte additionnel."
        )

    # 1. Tenter Groq d'abord si configuré
    if groq_client:
        candidates = [
            os.getenv('GROQ_JUDGE_MODEL', 'qwen/qwen3.8-27b'),
            'qwen/qwen3.8-27b',
            'openai/gpt-oss-120b',
            'openai/gpt-oss-20b',
            'allam-2-7b'
        ]
        seen = set()
        models = [m for m in candidates if m and not (m in seen or seen.add(m))]
        for model_name in models:
            try:
                response = groq_client.chat.completions.create(
                    model=model_name,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": prompt}
                    ],
                    temperature=0.1,
                    response_format={"type": "json_object"}
                )
                text = response.choices[0].message.content.strip()
                return json.loads(text)
            except Exception as e:
                err_str = str(e).lower()
                if '404' in err_str or 'model_not_found' in err_str:
                    continue
                print(f"  [Groq {model_name}] échec: {e}")

    # 2. Repli sur Mistral
    try:
        consolidation_model = os.getenv('MISTRAL_CONSOLIDATION_MODEL', 'mistral-small-latest')
        response = _call_mistral_with_retry(
            model=consolidation_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ],
            response_format={"type": "json_object"},
            temperature=0.1
        )
        text = response.choices[0].message.content.strip()
        return json.loads(text)
    except Exception as e:
        print(f"  [Mistral] échec LLM: {e}")
        return {}


def _find_temporal_overlaps(segments):
    """Détecte les paires de speakers qui parlent en même temps → ne peuvent PAS être la même personne."""
    from collections import defaultdict
    speaker_intervals = defaultdict(list)
    for seg in segments:
        speaker_intervals[seg['speaker']].append((seg['start'], seg['end']))

    cannot_merge = set()
    speakers = list(speaker_intervals.keys())
    for i in range(len(speakers)):
        for j in range(i + 1, len(speakers)):
            sp_a, sp_b = speakers[i], speakers[j]
            for (a_start, a_end) in speaker_intervals[sp_a]:
                for (b_start, b_end) in speaker_intervals[sp_b]:
                    overlap = min(a_end, b_end) - max(a_start, b_start)
                    if overlap > 0.5:
                        cannot_merge.add((min(sp_a, sp_b), max(sp_a, sp_b)))
                        break
                else:
                    continue
                break
    return cannot_merge


def consolidate_speakers(segments):
    """Fusionne les locuteurs éphémères/dupliqués avec analyse temporelle et garde de sécurité."""
    if not segments:
        return {}

    from collections import defaultdict
    counts = defaultdict(int)
    durations = defaultdict(float)
    for s in segments:
        counts[s['speaker']] += 1
        durations[s['speaker']] += (s.get('end', 0) - s.get('start', 0))

    unique_speakers = sorted(counts.keys())
    if len(unique_speakers) <= 2:
        return {}

    # Détecter les paires en chevauchement temporel audio
    cannot_merge = _find_temporal_overlaps(segments)

    # Séparer locuteurs réguliers vs locuteurs mineurs/éphémères
    major_speakers = [sp for sp in unique_speakers if counts[sp] > 3 or durations[sp] >= 20.0]
    minor_speakers = [sp for sp in unique_speakers if sp not in major_speakers]

    mapping = {}

    if minor_speakers and major_speakers:
        minor_contexts = []
        for i, s in enumerate(segments):
            if s['speaker'] in minor_speakers:
                prev_ctx = f"[{segments[i-1]['speaker']}]: {segments[i-1]['text']}" if i > 0 else ""
                curr_ctx = f"==> [{s['speaker']}]: {s['text']}"
                next_ctx = f"[{segments[i+1]['speaker']}]: {segments[i+1]['text']}" if i < len(segments)-1 else ""
                minor_contexts.append(
                    f"Intervention {s['speaker']} ({s.get('start',0):.1f}s-{s.get('end',0):.1f}s):\n"
                    f"  {prev_ctx}\n  {curr_ctx}\n  {next_ctx}"
                )

        prompt = f"""Tu es un expert en diarisation de réunions professionnelles.
L'analyse acoustique a identifié {len(major_speakers)} participants majeurs actifs : {major_speakers}.
Ces participants majeurs sont TOUS DES PERSONNES DISTINCTES. Ne les fusionne JAMAIS entre eux.

Cependant, les identifiants suivants {minor_speakers} sont des locuteurs éphémères (1 ou 2 phrases courtes) qui sont en réalité l'un des participants majeurs parlant brièvement.

Voici les contextes où ces locuteurs mineurs interviennent :
{chr(10).join(minor_contexts[:30])}

RÈGLES :
1. Pour chaque locuteur de {minor_speakers}, détermine à quel locuteur majeur ({major_speakers}) il correspond le plus probablement selon le dialogue.
2. Si un locuteur mineur est un vrai participant séparé ou impossible à rattacher avec certitude, ne l'inclus pas.
3. Réponds UNIQUEMENT avec un JSON de mapping : {{ "locuteur_mineur": "locuteur_majeur" }}.
Exemple : {{ "speaker_7": "speaker_3" }}
"""
        raw_map = _call_llm_json(prompt)
        if isinstance(raw_map, dict):
            mapping.update(raw_map)

    # Filtrer et valider le mapping
    valid_mapping = {}
    for dup, principal in mapping.items():
        if dup not in unique_speakers or principal not in unique_speakers or dup == principal:
            continue
        pair = (min(dup, principal), max(dup, principal))
        if pair in cannot_merge:
            print(f"  ⚠ Fusion {dup}→{principal} REJETÉE (chevauchement audio)")
            continue
        valid_mapping[dup] = principal

    # Garde de sécurité : préserver au moins 50% des locuteurs
    remaining_count = len(set(unique_speakers) - set(valid_mapping.keys()))
    min_allowed = max(2, len(unique_speakers) // 2)
    if remaining_count < min_allowed:
        print(f"  ⚠ Garde de sécurité: mapping réduirait trop les speakers ({remaining_count} < {min_allowed}). Annulé.")
        return {}

    if valid_mapping:
        print(f"Intelligence Artificielle : Fusion des locuteurs détectée : {valid_mapping}")
        print(f"  Speakers: {len(unique_speakers)} → {remaining_count}")
    return valid_mapping


def identify_speaker_names(segments):
    """Identifie les noms réels des speakers par auto-présentation ET interpellation croisée."""
    if not segments:
        return {}

    unique_speakers = list(dict.fromkeys(s['speaker'] for s in segments))
    if not unique_speakers:
        return {}

    conversation_flow = "\n".join(
        f"[{s['speaker']}]: {s['text']}"
        for s in segments[:130]
    )

    prompt = f"""Tu es un expert en analyse de réunions professionnelles.
Identifie le NOM ou PRÉNOM RÉEL de chaque participant ({unique_speakers}) à partir de la transcription.

MÉTHODES D'IDENTIFICATION :
1. AUTO-PRÉSENTATION : Le participant annonce son nom ("I'm Rita", "Hi, I'm Jason Somerville", "I'm Julian Geddes", "Je m'appelle Marc").
2. INTERPELLATION CROISÉE : Un participant s'adresse directement à un autre ("Rita, what do you think?", "Lucy, can you explain?", "Frank, explain...").
3. CONVERSATION : Les rôles et responsabilités abordés au fil de la discussion.

RÈGLES IMPORTANTES :
- N'attribue un nom QUE si tu as une preuve claire dans les paroles échangées.
- Chaque participant doit avoir un nom UNIQUE (aucun doublon de nom).
- Ne confonds pas les personnes absentes ou excusées avec les personnes qui parlent.
- Privilégie le prénom ou Prénom Nom (ex: "Rita", "Julian Geddes", "Jason Somerville").
- Réponds UNIQUEMENT avec un JSON strict : {{ "speaker_X": "Nom" }}.

TRANSCRIPTION :
{conversation_flow}
"""

    raw_names = _call_llm_json(prompt)
    if not isinstance(raw_names, dict) or not raw_names:
        return {}

    full_text = " ".join(s.get('text', '') for s in segments)
    validated_names = {}
    used_names = set()

    for sp in unique_speakers:
        val = raw_names.get(sp)
        if not val:
            continue
        name = val.get('name', '') if isinstance(val, dict) else str(val)
        name = name.strip()
        if not name or name.casefold() == sp.casefold() or len(name) > 60:
            continue

        first_name = name.split()[0]
        # Vérification par regex mot entier dans la transcription
        if not re.search(rf"\b{re.escape(first_name)}\b", full_text, re.IGNORECASE):
            print(f"  Note: Nom '{name}' ignoré pour {sp} (non retrouvé dans la transcription)")
            continue

        if first_name.casefold() in used_names:
            print(f"  Note: Nom '{name}' déjà attribué, ignoré pour {sp}")
            continue

        validated_names[sp] = name
        used_names.add(first_name.casefold())
        print(f"  ✓ {sp} → '{name}'")

    return validated_names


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

        # Léger délai avant le post-traitement IA
        time.sleep(1)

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