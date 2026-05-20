import os
import json
import time
import requests
import re
from redis import Redis
from dotenv import load_dotenv
from langchain_mistralai import ChatMistralAI
from langchain_core.prompts import ChatPromptTemplate

load_dotenv()

# Connexions
redis_client = Redis(
    host=os.getenv('REDIS_HOST'),
    port=int(os.getenv('REDIS_PORT')),
    decode_responses=True
)

NESTJS_API_URL = os.getenv('NESTJS_API_URL')

# Initialiser Mistral AI
llm = ChatMistralAI(
    mistral_api_key=os.getenv('MISTRAL_API_KEY'),
    model=os.getenv('MISTRAL_LLM_MODEL', 'mistral-large-latest'),
    temperature=0.3
)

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

    # Appel LLM
    try:
        chain = summary_prompt | llm
        response = chain.invoke({'transcription': transcription, 'chat': chat_text})
        result = json.loads(clean_json_response(response.content))

        print(f"Summary generated for recording: {recording_id}")

        # Envoyer à NestJS
        requests.patch(
            f"{NESTJS_API_URL}/recordings/{recording_id}/summary",
            json=result,
            timeout=30
        )
        print(f"Summary saved for recording: {recording_id}")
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

    # Appel LLM
    try:
        chain = semantic_prompt | llm
        response = chain.invoke({'transcription': transcription, 'chat': chat_text})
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

        except KeyboardInterrupt:
            print("LLM Worker stopped")
            break
        except Exception as e:
            print(f"Worker loop error: {e}")
            time.sleep(2)

if __name__ == '__main__':
    main()