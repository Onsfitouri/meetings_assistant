import os
import json
import time
import requests
import re
from pathlib import Path
from redis import Redis
from dotenv import load_dotenv
from langchain_mistralai import ChatMistralAI
from langchain_core.prompts import ChatPromptTemplate

# Compteur de jobs pour IDs uniques dans Redis
_job_counter = 0

load_dotenv()
load_dotenv(Path(__file__).resolve().parent.parent / '.env', override=False)

# Le fichier racine contient la clé renouvelée; les paramètres locaux restent
# chargés depuis ai_workers/.env quand ils existent déjà dans l'environnement.
root_env = Path(__file__).resolve().parent.parent / '.env'
if root_env.is_file():
    from dotenv import dotenv_values
    root_values = dotenv_values(root_env)
    if root_values.get('MISTRAL_API_KEY'):
        os.environ['MISTRAL_API_KEY'] = root_values['MISTRAL_API_KEY']

# Connexions
redis_client = Redis(
    host=os.getenv('REDIS_HOST'),
    port=int(os.getenv('REDIS_PORT')),
    socket_timeout=None,
    socket_connect_timeout=5,
    decode_responses=True
)

NESTJS_API_URL = os.getenv('NESTJS_API_URL')

# Initialiser Mistral AI
llm = ChatMistralAI(
    mistral_api_key=os.getenv('MISTRAL_API_KEY'),
    model=os.getenv('MISTRAL_LLM_MODEL', 'ministral-8b-latest'),
    temperature=0.3,
    max_retries=0
)

MISTRAL_LLM_MAX_RETRIES = max(1, int(os.getenv('MISTRAL_LLM_MAX_RETRIES', '3')))

# cleaning function to remove ```json ... ``` or ``` ... ``` from LLM responses
def clean_json_response(text: str) -> str:
    text = re.sub(r'```(?:json)?\s*', '', text)
    text = text.replace('```', '')
    return text.strip()

# ========================
# PROMPTS
# ========================

summary_prompt = ChatPromptTemplate.from_template("""
Tu es un assistant spécialisé dans l'analyse de réunions professionnelles.
Analyse la transcription audio et le chat écrit suivants pour générer un compte rendu structuré. S'il y a des liens importants ou des accords pris dans le chat, inclus-les.

Transcription Audio:
{transcription}

Chat Écrit (messages tapés pendant la réunion):
{chat}


Génère un JSON avec cette structure exacte:
{{
    "summary": "résumé court en 3-5 phrases",
    "decisions": ["décision 1", "décision 2"],
    "action_items": [
        {{"task": "tâche", "assignee": "personne si mentionnée", "deadline": "délai si mentionné"}}
    ],
    "key_points": ["point clé 1", "point clé 2"]
}}

Réponds UNIQUEMENT avec le JSON, sans texte supplémentaire.
""")

semantic_prompt = ChatPromptTemplate.from_template("""
Tu es un expert en analyse sémantique de contenu.
Analyse la transcription audio et le chat écrit suivants d'une réunion professionnelle.

Transcription Audio:
{transcription}

Chat Écrit:
{chat}

Génère un JSON avec cette structure exacte:
{{
    "main_topics": ["sujet principal 1", "sujet principal 2"],
    "keywords": ["mot clé 1", "mot clé 2", "mot clé 3"],
    "concepts": ["concept 1", "concept 2"],
    "tone": "professionnel/détendu/tendu/neutre",
    "language": "langue détectée"
}}

Réponds UNIQUEMENT avec le JSON, sans texte supplémentaire.
""")

# ========================
# TRAITEMENT
# ========================

def invoke_llm_with_retry(chain, input_data, max_retries=MISTRAL_LLM_MAX_RETRIES):
    """Appelle le LLM avec retry et backoff exponentiel pour gérer les rate limits."""
    retry_delay = 2  # Commence à 2 secondes
    
    for attempt in range(max_retries):
        try:
            response = chain.invoke(input_data)
            return response
        except Exception as e:
            error_str = str(e)
            # Vérifier si c'est un rate limit (429) ou une erreur temporaire
            is_rate_limit = "429" in error_str or "rate_limit" in error_str.lower() or "too many requests" in error_str.lower()
            
            if attempt < max_retries - 1:
                if is_rate_limit:
                    # La limite Mistral est généralement une fenêtre d'une minute.
                    wait_time = 60 * (attempt + 1)
                    print(f"Rate limit detected (attempt {attempt + 1}/{max_retries}). Waiting {wait_time}s before retry...")
                else:
                    # Pour les autres erreurs, backoff moins agressif
                    wait_time = retry_delay * (2 ** attempt)  # 2s, 4s, 8s, 16s, 32s
                    print(f"LLM error (attempt {attempt + 1}/{max_retries}): {error_str}. Retrying in {wait_time}s...")
                time.sleep(wait_time)
            else:
                print(f"All {max_retries} attempts failed. Final error: {error_str}")
                raise

def process_summary(job_data: dict):
    recording_id = job_data.get('recordingId')
    transcription = job_data.get('transcription')
    chat_history_raw = job_data.get('chatHistory')

    chat_text = "Aucun message dans le chat."
    if chat_history_raw:
        try:
            chat_msgs = json.loads(chat_history_raw) if isinstance(chat_history_raw, str) else chat_history_raw
            if isinstance(chat_msgs, list) and len(chat_msgs) > 0:
                chat_text = "\n".join([f"[{m.get('time', '')}] {m.get('speaker', 'Inconnu')}: {m.get('text', '')}" for m in chat_msgs])
        except:
            pass

    print(f"Processing summary for recording: {recording_id}")

    # Appel LLM avec retry
    try:
        chain = summary_prompt | llm
        response = invoke_llm_with_retry(chain, {'transcription': transcription, 'chat': chat_text})
        result = json.loads(clean_json_response(response.content))

        print(f"Summary generated for recording: {recording_id}")

        # Envoyer à NestJS
        requests.patch(
            f"{NESTJS_API_URL}/recordings/{recording_id}/summary",
            json=result,
            timeout=30
        )
        print(f"Summary saved for recording: {recording_id}")

        # ── Déclencher le scoring du résumé ──────────────────────────
        try:
            publish_scoring_job({
                'type': 'summary',
                'recordingId': recording_id,
                'transcription': transcription,
                'summary': json.dumps(result, ensure_ascii=False),
            })
            print(f"Scoring job queued for recording: {recording_id}")
        except Exception as score_err:
            print(f"Warning: Could not queue scoring job: {score_err}")

    except Exception as e:
        print(f"Error in process_summary: {e}")

def process_semantic(job_data: dict):
    recording_id = job_data.get('recordingId')
    transcription = job_data.get('transcription')
    chat_history_raw = job_data.get('chatHistory')
    
    chat_text = "Aucun message dans le chat."
    if chat_history_raw:
        try:
            chat_msgs = json.loads(chat_history_raw) if isinstance(chat_history_raw, str) else chat_history_raw
            if isinstance(chat_msgs, list) and len(chat_msgs) > 0:
                chat_text = "\n".join([f"[{m.get('time', '')}] {m.get('speaker', 'Inconnu')}: {m.get('text', '')}" for m in chat_msgs])
        except:
            pass
            
    print(f"Processing semantic analysis for recording: {recording_id}")

    # Appel LLM avec retry
    try:
        chain = semantic_prompt | llm
        response = invoke_llm_with_retry(chain, {'transcription': transcription, 'chat': chat_text})
        result = json.loads(clean_json_response(response.content.strip()))

        print(f"Semantic analysis done for recording: {recording_id}")

        # Envoyer à NestJS
        requests.patch(
            f"{NESTJS_API_URL}/recordings/{recording_id}/semantic",
            json=result,
            timeout=30
        )
        print(f"Semantic analysis saved for recording: {recording_id}")
    except Exception as e:
        print(f"Error in process_semantic: {e}")

# ========================
# SCORING JOB PUBLISHER
# ========================

def publish_scoring_job(data: dict):
    """Publie un job dans la queue Redis du scoring worker."""
    global _job_counter
    _job_counter += 1
    job_id = f"llm-{int(time.time())}-{_job_counter}"
    redis_client.hset(f'bull:scoring:{job_id}', 'data', json.dumps(data))
    redis_client.rpush('bull:scoring:wait', job_id)


# ========================
# MAIN LOOP
# ========================

def main():
    print(f"LLM Worker started (Mistral AI), waiting for jobs...")

    while True:
        try:
            # Écouter les deux queues
            job = redis_client.blpop(
                ['bull:summary:wait', 'bull:semantic:wait'],
                timeout=5
            )

            if job:
                queue_name, job_id = job
                print(f"Got job ID: {job_id} from queue: {queue_name}")

                # Récupérer les données
                job_data_raw = redis_client.hget(
                    f'bull:{queue_name.split(":")[1]}:{job_id}',
                    'data'
                )

                if job_data_raw:
                    job_data = json.loads(job_data_raw)

                    if 'summary' in queue_name:
                        process_summary(job_data)
                    elif 'semantic' in queue_name:
                        process_semantic(job_data)
                    
                    # Petit délai pour étaler les requêtes et éviter les rate limits
                    time.sleep(1)

        except KeyboardInterrupt:
            print("LLM Worker stopped")
            break
        except Exception as e:
            print(f"Worker loop error: {e}")
            time.sleep(2)

if __name__ == '__main__':
    main()