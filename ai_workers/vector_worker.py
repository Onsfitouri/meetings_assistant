import os
import json
import time
import re
import io
import requests
from datetime import datetime, timedelta
from pathlib import Path
from redis import Redis
from dotenv import load_dotenv
from langchain_mistralai import ChatMistralAI, MistralAIEmbeddings
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.documents import Document

# Compteur de jobs pour IDs uniques dans Redis
_job_counter = 0

# Document parsing (optionnel selon disponibilité)
try:
    import fitz  # PyMuPDF
    HAS_PYMUPDF = True
except ImportError:
    HAS_PYMUPDF = False

try:
    from docx import Document as DocxDocument
    HAS_DOCX = True
except ImportError:
    HAS_DOCX = False

load_dotenv()
root_env = Path(__file__).resolve().parent.parent / '.env'
if root_env.is_file():
    from dotenv import dotenv_values
    root_values = dotenv_values(root_env)
    if root_values.get('MISTRAL_API_KEY'):
        os.environ['MISTRAL_API_KEY'] = root_values['MISTRAL_API_KEY']

# --- Config & Connexions ---
redis_client = Redis(
    host=os.getenv('REDIS_HOST', 'localhost'),
    port=int(os.getenv('REDIS_PORT', '6379')),
    socket_timeout=None,
    socket_connect_timeout=5,
    decode_responses=True
)

CHROMA_HOST = os.getenv('CHROMA_HOST', 'localhost')
CHROMA_PORT = os.getenv('CHROMA_PORT', '8000')
NESTJS_API_URL = os.getenv('NESTJS_API_URL')

# --- Initialisation LangChain ---
print(f"Using Mistral AI Embeddings ({os.getenv('MISTRAL_EMBEDDING_MODEL', 'mistral-embed')})...")
embeddings = MistralAIEmbeddings(
    mistral_api_key=os.getenv('MISTRAL_API_KEY'),
    model=os.getenv('MISTRAL_EMBEDDING_MODEL', 'mistral-embed')
)

print("Connecting to ChromaDB...")
vector_db = Chroma(
    collection_name="meetings_transcript",
    embedding_function=embeddings,
    persist_directory="./chroma_data",
)

llm = ChatMistralAI(
    mistral_api_key=os.getenv('MISTRAL_API_KEY'),
    model=os.getenv('MISTRAL_LLM_MODEL', 'ministral-8b-latest'),
    temperature=0.3,
    max_retries=0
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
    """Extrait les filtres simples sans consommer un appel LLM supplémentaire."""
    normalized = question.lower()
    filters = {}

    participants_match = re.search(r'(?:avec|de|pour)\s+(\d+)\s+participants?', normalized)
    if participants_match:
        filters["participantsCount"] = int(participants_match.group(1))

    date_match = re.search(r'\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b', normalized)
    if date_match:
        day, month, year = date_match.groups()
        year_number = int(year) if year else datetime.now().year
        filters["meetingDate"] = f"{year_number:04d}-{int(month):02d}-{int(day):02d}"
    elif "hier" in normalized:
        filters["meetingDate"] = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")
    elif "aujourd'hui" in normalized or "aujourd’hui" in normalized:
        filters["meetingDate"] = datetime.now().strftime("%Y-%m-%d")

    print(f"Extracted filters locally: {filters}")
    return filters

# --- Fonctions de traitement ---

def extract_text_from_url(url: str) -> str:
    """Télécharge une URL et extrait le texte si c'est un PDF, DOCX, TXT ou lien Google Docs."""
    try:
        # Transformation des URLs Google Docs/Drive
        if 'docs.google.com/document/d/' in url:
            match = re.search(r'/d/([a-zA-Z0-9-_]+)', url)
            if match:
                doc_id = match.group(1)
                url = f"https://docs.google.com/document/d/{doc_id}/export?format=txt"
        elif 'drive.google.com/file/d/' in url:
            match = re.search(r'/d/([a-zA-Z0-9-_]+)', url)
            if match:
                doc_id = match.group(1)
                url = f"https://drive.google.com/uc?export=download&id={doc_id}"

        resp = requests.get(url, timeout=15)
        if resp.status_code != 200:
            return ""
        
        content_type = resp.headers.get('Content-Type', '')
        content = resp.content
        
        # PDF via PyMuPDF
        if ('pdf' in content_type or url.lower().endswith('.pdf')) and HAS_PYMUPDF:
            doc = fitz.open(stream=io.BytesIO(content), filetype="pdf")
            text = "\n".join([page.get_text() for page in doc])
            doc.close()
            return text.strip()
        
        # DOCX via python-docx
        if ('word' in content_type or url.lower().endswith('.docx')) and HAS_DOCX:
            doc = DocxDocument(io.BytesIO(content))
            return "\n".join([p.text for p in doc.paragraphs if p.text.strip()])
        
        # TXT / plain text
        if 'text' in content_type or url.lower().endswith('.txt'):
            return resp.text.strip()
        
    except Exception as e:
        print(f"Warning: Impossible d'extraire le contenu de {url}: {e}")
    return ""


def extract_chat_documents(chat_history_json: str, recording_id: str, meeting_title: str, meeting_date: str, participants_count: int) -> list:
    """Analyse le chatHistory, extrait les URLs de documents et les vectorise."""
    if not chat_history_json:
        return []
    
    try:
        messages = json.loads(chat_history_json) if isinstance(chat_history_json, str) else chat_history_json
    except Exception:
        return []
    
    # Regex pour détecter les URLs dans les messages
    url_pattern = re.compile(r'https?://[^\s<>"\']+', re.IGNORECASE)
    # Extensions de documents supportés
    doc_extensions = ('.pdf', '.docx', '.doc', '.txt')
    
    documents = []
    seen_urls = set()
    
    for msg in messages:
        text = msg.get('message', '') or msg.get('text', '') or ''
        urls = url_pattern.findall(text)
        
        for url in urls:
            # On ne traite que les URLs qui pointent vers des documents reconnus ou des Google Docs/Drive
            url_lower = url.lower().rstrip('.,;)')
            
            is_valid_ext = any(url_lower.endswith(ext) for ext in doc_extensions)
            is_google_doc = 'docs.google.com/document/d/' in url_lower
            is_google_drive = 'drive.google.com/file/d/' in url_lower
            
            if not (is_valid_ext or is_google_doc or is_google_drive):
                continue
                
            if url in seen_urls:
                continue
            seen_urls.add(url)
            
            print(f"  Extracting document from chat URL: {url}")
            doc_text = extract_text_from_url(url)
            
            if not doc_text or len(doc_text) < 50:
                print(f"  Skipping (no usable content): {url}")
                continue
            
            # Chunking simple : segments de 1000 caractères avec chevauchement de 100
            chunk_size = 1000
            overlap = 100
            chunks = []
            for i in range(0, len(doc_text), chunk_size - overlap):
                chunk = doc_text[i:i + chunk_size]
                if len(chunk) >= 50:
                    chunks.append(chunk)
            
            sender = msg.get('displayName') or msg.get('nick', 'Participant')
            
            if is_google_doc:
                filename = "Google_Doc"
            elif is_google_drive:
                filename = "Google_Drive_File"
            else:
                filename = url.split('/')[-1]
            
            for idx, chunk in enumerate(chunks):
                doc = Document(
                    page_content=f"[Document: {filename}] {chunk}",
                    metadata={
                        "recordingId": recording_id,
                        "source": "chat_document",
                        "documentUrl": url,
                        "documentFilename": filename,
                        "sharedBy": sender,
                        "chunkIndex": idx,
                        "meetingTitle": meeting_title,
                        "meetingDate": meeting_date,
                        "participantsCount": participants_count
                    }
                )
                documents.append(doc)
            
            print(f"  Indexed {len(chunks)} chunks from document: {filename}")
    
    return documents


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
    chat_history = job_data.get('chatHistory', '')

    documents = []
    for seg in segments:
        doc = Document(
            page_content=f"{seg['speaker']}: {seg['text']}",
            metadata={
                "recordingId": recording_id,
                "speaker": seg['speaker'],
                "startTime": seg.get('start', 0),
                "endTime": seg.get('end', 0),
                "meetingTitle": meeting_title,
                "meetingDate": meeting_date,
                "participantsCount": participants_count
            }
        )
        documents.append(doc)

    # Extraction et indexation des documents partagés dans le chat
    if chat_history:
        print(f"Scanning chat history for shared documents...")
        chat_docs = extract_chat_documents(chat_history, recording_id, meeting_title, meeting_date, participants_count)
        if chat_docs:
            print(f"Found {len(chat_docs)} document chunks from chat to vectorize.")
            documents.extend(chat_docs)

    # Nettoyage des anciens documents pour éviter les doublons lors des re-vectorisations
    try:
        vector_db._collection.delete(where={"recordingId": recording_id})
        print(f"Cleared existing vectorized segments for recording {recording_id}")
    except Exception as e:
        print(f"Warning: Could not clear old segments for recording {recording_id}: {e}")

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

def get_all_meetings_summary():
    """Récupère la liste de toutes les réunions depuis l'API NestJS pour aider le RAG global."""
    try:
        # On utilise l'URL de l'API interne
        response = requests.get(f"{NESTJS_API_URL}/recordings", timeout=5)
        if response.status_code == 200:
            meetings = response.json()
            if not isinstance(meetings, list):
                return ""
            summary = "LISTE RÉELLE DE TOUTES LES RÉUNIONS DANS LA BASE :\n"
            for m in meetings:
                title = m.get('title') or "Sans titre"
                date = m.get('createdAt', '').split('T')[0]
                summary += f"- {title} (ID: {m.get('id')}, Date: {date})\n"
            return summary
    except Exception as e:
        print(f"Note: Impossible de récupérer le catalogue des réunions : {e}")
    return ""

def process_chat(job_data: dict):
    question = job_data.get('question')
    chat_id = job_data.get('chatId') 

    print(f"Processing chat query: {question}")

    # 1. Extraction des filtres (Sécurité + Contexte)
    explicit_recording_id = job_data.get('recordingId')
    allowed_ids = job_data.get('allowedRecordingIds', [])
    is_admin = job_data.get('isAdmin', False)

    security_filter = None
    if not is_admin:
        # Sécurité : Liste blanche d'IDs autorisés pour cet utilisateur
        if allowed_ids:
            security_filter = {"recordingId": {"$in": allowed_ids}}
        else:
            # Si aucune réunion n'est autorisée, on force un filtre vide qui ne trouvera rien
            security_filter = {"recordingId": "NONE_AUTHORIZED"}

    # Filtres sémantiques (extraits de la question ou explicites)
    context_filters = None
    if explicit_recording_id:
        context_filters = {"recordingId": explicit_recording_id}
    else:
        context_filters = extract_filters(question)
    
    # Fusion des filtres via $and si nécessaire
    final_filter = None
    if security_filter and context_filters:
        # On vérifie si context_filters ne contredit pas la sécurité
        final_filter = {"$and": [security_filter, context_filters]}
    elif security_filter:
        final_filter = security_filter
    elif context_filters:
        final_filter = context_filters

    # 2. Recherche de similarité (MMR pour la diversité)
    try:
        search_k = 15 if explicit_recording_id else 40
        print(f"Searching with k={search_k} | Filter: {final_filter}")
        
        docs = vector_db.max_marginal_relevance_search(
            question, 
            k=search_k, 
            fetch_k=100,
            filter=final_filter
        )
    except Exception as e:
        print(f"Search error: {e}")
        docs = []
    
    # 3. Préparation du contexte
    context_parts = []
    
    # AJOUT : Si recherche globale, on injecte le catalogue réel des réunions
    if not explicit_recording_id:
        keywords = ["réunion", "liste", "quelles", "titre", "combien", "existe", "accés"]
        if any(word in question.lower() for word in keywords):
            catalog = get_all_meetings_summary()
            if catalog:
                context_parts.append(catalog)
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
    try:
        chain = chat_prompt | llm
        rag_start = time.time()
        response = chain.invoke({
            "context": context_text,
            "question": question
        })
        latency_ms = round((time.time() - rag_start) * 1000)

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

        # ── Déclencher le scoring RAG ──────────────────────────────
        try:
            target_recording_id = explicit_recording_id or (docs[0].metadata.get('recordingId') if docs else None)
            publish_scoring_job({
                'type': 'rag',
                'recordingId': target_recording_id,
                'chatId': chat_id,
                'question': question,
                'answer': response.content,
                'sources': [{'page_content': d.page_content, **d.metadata} for d in docs[:10]],
                'latencyMs': latency_ms,
            })
            print(f"Scoring job queued for RAG chat (recordingId={target_recording_id})")
        except Exception as score_err:
            print(f"Warning: Could not queue RAG scoring job: {score_err}")

    except Exception as e:
        print(f"Error in process_chat: {e}")

# --- Scoring Job Publisher ---

def publish_scoring_job(data: dict):
    """Publie un job dans la queue Redis du scoring worker."""
    global _job_counter
    _job_counter += 1
    job_id = f"vec-{int(time.time())}-{_job_counter}"
    redis_client.hset(f'bull:scoring:{job_id}', 'data', json.dumps(data))
    redis_client.rpush('bull:scoring:wait', job_id)


# --- Main Loop ---

def main():
    print(f"Vector Worker started (Mistral AI), waiting for jobs...")

    while True:
        try:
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
