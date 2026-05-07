import os
import json
import time
import requests
from redis import Redis
from dotenv import load_dotenv
from langchain_huggingface import HuggingFaceEndpointEmbeddings
from langchain_chroma import Chroma
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.documents import Document

load_dotenv()

# --- Config & Connexions ---
redis_client = Redis(
    host=os.getenv('REDIS_HOST', 'localhost'),
    port=int(os.getenv('REDIS_PORT', '6379')),
    decode_responses=True
)

CHROMA_HOST = os.getenv('CHROMA_HOST', 'localhost')
CHROMA_PORT = os.getenv('CHROMA_PORT', '8000')
NESTJS_API_URL = os.getenv('NESTJS_API_URL')

# --- Initialisation LangChain ---
print("Using HuggingFace Inference API for Embeddings (MiniLM-L12)...")
embeddings = HuggingFaceEndpointEmbeddings(
    model="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    huggingfacehub_api_token=os.getenv('HF_TOKEN')
)

print("Connecting to ChromaDB...")
vector_db = Chroma(
    collection_name="meetings_transcript",
    embedding_function=embeddings,
    persist_directory="./chroma_data",
)

llm = ChatGroq(
    api_key=os.getenv('GROQ_API_KEY'),
    model=os.getenv('GROQ_MODEL', 'llama-3.3-70b-versatile'),
    temperature=0.3
)

# --- Prompts ---
chat_prompt = ChatPromptTemplate.from_template("""
Tu es l'assistant intelligent de l'entreprise. Tu as accès aux transcriptions de toutes les réunions passées.
Utilise les extraits de réunions suivants pour répondre à la question de l'utilisateur.

Si tu ne trouves pas la réponse dans les extraits, dis-le poliment mais n'invente rien.
Réponds toujours en français de manière professionnelle.
Sois précis et cite les ID de réunion ou les titres si disponibles dans le contexte.

CONTEXTE (Extraits de réunions):
{context}

QUESTION DE L'UTILISATEUR:
{question}

RÉPONSE:
""")

filter_prompt = ChatPromptTemplate.from_template("""
Analyse la question de l'utilisateur et extrais les filtres de métadonnées sous forme de JSON.
Les métadonnées disponibles sont:
- meetingDate (format YYYY-MM-DD)
- participantsCount (nombre entier)
- meetingTitle (chaîne de caractères)

La date d'aujourd'hui est: {current_date}

Si la question mentionne "aujourd'hui", utilise {current_date}.
Si la question mentionne "hier", calcule la date correspondante.

Réponds UNIQUEMENT avec le JSON des filtres. Si aucun filtre n'est trouvé, réponds {{}}.
Exemple: "réunion du 6 mai" -> {{"meetingDate": "2026-05-06"}}
Exemple: "réunion avec 9 participants" -> {{"participantsCount": 9}}
Exemple: "que s'est-il passé aujourd'hui ?" -> {{"meetingDate": "{current_date}"}}

JSON:
""")

def extract_filters(question: str) -> dict:
    try:
        current_date = time.strftime("%Y-%m-%d")
        chain = filter_prompt | llm
        response = chain.invoke({"question": question, "current_date": current_date})
        
        # Nettoyage de la réponse
        text = response.content.strip()
        if "```" in text:
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        
        filters = json.loads(text.strip())
        print(f"Extracted filters: {filters}")
        return filters
    except Exception as e:
        print(f"Error extracting filters: {e}")
        return {}

# --- Fonctions de traitement ---

def process_ingestion(job_data: dict):
    recording_id = job_data.get('recordingId')
    segments = job_data.get('segments', []) # Liste de {speaker, startTime, endTime, text}

    if not segments:
        print(f"No segments to vectorize for recording {recording_id}")
        return

    print(f"Vectorizing {len(segments)} segments for recording {recording_id}...")

    # Metadata from job
    meeting_title = job_data.get('meetingTitle', 'Réunion sans titre')
    meeting_date = job_data.get('meetingDate', '')
    participants_count = job_data.get('participantsCount', 0)

    documents = []
    for seg in segments:
        # Création d'un document LangChain pour chaque segment
        doc = Document(
            page_content=f"{seg['speaker']}: {seg['text']}",
            metadata={
                "recordingId": recording_id,
                "speaker": seg['speaker'],
                "startTime": seg['start'],
                "endTime": seg['end'],
                "meetingTitle": meeting_title,
                "meetingDate": meeting_date,
                "participantsCount": participants_count
            }
        )
        documents.append(doc)

    # Ajout à ChromaDB avec Retry
    max_retries = 3
    for attempt in range(max_retries):
        try:
            vector_db.add_documents(documents)
            print(f"Successfully indexed segments for recording {recording_id}")
            break
        except Exception as e:
            if attempt < max_retries - 1:
                print(f"Embedding failed (attempt {attempt+1}/{max_retries}). Retrying in 5s... Error: {e}")
                time.sleep(5)
            else:
                print(f"Failed to index segments after {max_retries} attempts: {e}")
                raise e

def process_chat(job_data: dict):
    question = job_data.get('question')
    chat_id = job_data.get('chatId') 

    print(f"Processing chat query: {question}")

    # 1. Extraction des filtres
    explicit_recording_id = job_data.get('recordingId')
    
    if explicit_recording_id:
        print(f"Targeting specific recording: {explicit_recording_id}")
        filters = {"recordingId": explicit_recording_id}
    else:
        filters = extract_filters(question)
    
    # 2. Recherche de similarité
    try:
        # On augmente k pour avoir plus de contexte
        docs = vector_db.similarity_search(question, k=15, filter=filters if filters else None)
        
        # Si aucun résultat avec filtres, on réessaie sans filtres au cas où le LLM se soit trompé
        if not docs and filters and not explicit_recording_id:
            print("No results with filters, retrying without filters...")
            docs = vector_db.similarity_search(question, k=15)
    except Exception as e:
        print(f"Search error: {e}")
        docs = vector_db.similarity_search(question, k=15)
    
    # 3. Préparation du contexte
    context_parts = []
    for d in docs:
        m = d.metadata
        title = m.get('meetingTitle', 'Sans titre')
        date = m.get('meetingDate', 'Date inconnue')
        speaker = m.get('speaker', 'Inconnu')
        time_sec = m.get('startTime', 0)
        
        context_parts.append(
            f"[Réunion: {title} ({date}) | ID: {m['recordingId']} | {speaker} à {time_sec}s]: {d.page_content}"
        )
    
    context_text = "\n\n".join(context_parts)

    # 4. Appel LLM
    chain = chat_prompt | llm
    response = chain.invoke({
        "context": context_text,
        "question": question
    })

    # 5. Envoyer la réponse à NestJS
    requests.post(
        f"{NESTJS_API_URL}/assistant/callback",
        json={
            "chatId": chat_id,
            "answer": response.content,
            "sources": [d.metadata for d in docs]
        },
        timeout=30
    )
    print("Chat response sent back to NestJS")

# --- Main Loop ---

def main():
    print("Vector Worker started, waiting for jobs...")

    while True:
        try:
            # Écouter les queues vectorize et chat
            job = redis_client.blpop(
                ['bull:vectorize:wait', 'bull:chat:wait'],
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

                    if 'vectorize' in queue_name:
                        process_ingestion(job_data)
                    elif 'chat' in queue_name:
                        process_chat(job_data)

        except KeyboardInterrupt:
            print("Vector Worker stopped")
            break
        except Exception as e:
            print(f"Vector Worker error: {e}")
            time.sleep(2)

if __name__ == '__main__':
    main()
