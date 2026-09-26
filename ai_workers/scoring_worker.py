"""
scoring_worker.py
-----------------
Worker Redis qui calcule les KPIs d'évaluation scientifique pour toutes les
sorties IA du système (transcription, diarisation, résumé, RAG).

KPIs implémentés :
  - Transcription : LLM-as-judge (qualité), TTR (richesse lexicale), RTF
  - Diarisation   : Gini speaker balance, speaker count, avg segment duration
  - Résumé        : ROUGE-1/2/L, Mistral cosine similarity, compression ratio,
                    faithfulness LLM-judge, coherence LLM-judge
  - RAG           : context relevance cosine, faithfulness LLM-judge,
                    answer relevance LLM-judge, hallucination risk, latency

Architecture du jugement :
  - JUGE  → Groq API (LLaMA 3.1, famille Meta ≠ Mistral) — GRATUIT, cross-family
  - EMBED → Mistral AI Embeddings (mistral-embed) — similarité sémantique
  → Cette séparation élimine le biais same-provider dans l'évaluation.
"""

import os
import json
import time
import re
import requests
import numpy as np
from groq import Groq
from redis import Redis
from dotenv import load_dotenv
try:
    from rouge_score import rouge_scorer
except Exception as e:
    print("Missing dependency 'rouge-score'. Install with: py -m pip install -r requirements.txt")
    raise
from langchain_mistralai import MistralAIEmbeddings

load_dotenv()

# ─── Connexions ───────────────────────────────────────────────────────────────
redis_client = Redis(
    host=os.getenv('REDIS_HOST', 'localhost'),
    port=int(os.getenv('REDIS_PORT', '6379')),
    socket_timeout=None,
    socket_connect_timeout=5,
    decode_responses=True
)

NESTJS_API_URL  = os.getenv('NESTJS_API_URL')
MISTRAL_API_KEY = os.getenv('MISTRAL_API_KEY')
GROQ_API_KEY    = os.getenv('GROQ_API_KEY')

# ── Juge cross-family : employé un modèle effectivement disponible sur ce compte Groq ─────
# La clé active ne fournit pas les alias LLaMA listés dans l'ancien setup ; on retombe
# sur un modèle réellement validé par l'API et on ignore les identifiants incompatibles.
groq_client = Groq(api_key=GROQ_API_KEY)
GROQ_JUDGE_MODEL_CANDIDATES = []
configured_model = os.getenv('GROQ_JUDGE_MODEL')
if configured_model:
    GROQ_JUDGE_MODEL_CANDIDATES.append(configured_model)
for candidate in [
    'qwen/qwen3.8-27b',
    'allam-2-7b',
    'openai/gpt-oss-20b',
    'openai/gpt-oss-120b'
]:
    if candidate not in GROQ_JUDGE_MODEL_CANDIDATES:
        GROQ_JUDGE_MODEL_CANDIDATES.append(candidate)
GROQ_JUDGE_MODEL = GROQ_JUDGE_MODEL_CANDIDATES[0]

# ── Embeddings : Mistral uniquement (similarité sémantique) ───────────────────
embeddings_model = MistralAIEmbeddings(
    mistral_api_key=MISTRAL_API_KEY,
    model=os.getenv('MISTRAL_EMBEDDING_MODEL', 'mistral-embed')
)

# ── ROUGE scorer (fr, ar, en — pas de stemmer pour multilingual) ──────────────
rouge = rouge_scorer.RougeScorer(['rouge1', 'rouge2', 'rougeL'], use_stemmer=False)

# ─── Utilitaires ──────────────────────────────────────────────────────────────

def safe_float(v, default=0.0) -> float:
    try:
        return float(v)
    except Exception:
        return default


def cosine_similarity(a: list, b: list) -> float:
    """Cosine similarity entre deux vecteurs."""
    a, b = np.array(a), np.array(b)
    norm_a, norm_b = np.linalg.norm(a), np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(a, b) / (norm_a * norm_b))


def mistral_similarity(text_a: str, text_b: str) -> float:
    """Similarité sémantique via embeddings Mistral (remplace BERTScore)."""
    try:
        vecs = embeddings_model.embed_documents([text_a[:4000], text_b[:4000]])
        return round(cosine_similarity(vecs[0], vecs[1]), 4)
    except Exception as e:
        print(f"Embedding error: {e}")
        return 0.0


def build_judge_prompt(template_str: str, inputs: dict) -> str:
    """Remplace les placeholders {key} dans le template par les valeurs d'inputs."""
    try:
        return template_str.format(**inputs)
    except KeyError as e:
        print(f"Prompt template KeyError: {e}")
        return template_str


def llm_judge(template_str: str, inputs: dict, max_retries=4) -> dict:
    """
    Appelle Groq comme juge cross-family avec retry et modèles de secours.
    - Famille : Meta LLaMA ≠ Mistral → élimine le biais same-provider
    - Gratuit : 14 400 req/jour sur Groq free tier
    - JSON mode natif pour une sortie structurée fiable
    """
    prompt_text = build_judge_prompt(template_str, inputs)
    retry_delay = 2

    for attempt in range(max_retries):
        for model_name in GROQ_JUDGE_MODEL_CANDIDATES:
            try:
                response = groq_client.chat.completions.create(
                    model=model_name,
                    messages=[
                        {
                            "role": "system",
                            "content": (
                                "Tu es un expert en évaluation de systèmes IA multilingues (français, arabe, anglais). "
                                "Tu dois répondre UNIQUEMENT avec un objet JSON valide, sans texte supplémentaire."
                            )
                        },
                        {"role": "user", "content": prompt_text}
                    ],
                    temperature=0.1,
                    max_tokens=512,
                    response_format={"type": "json_object"}
                )
                text = response.choices[0].message.content.strip()
                return json.loads(text)

            except Exception as e:
                error_str = str(e)
                error_lower = error_str.lower()
                is_404_model = '404' in error_str and 'model' in error_lower
                is_json_validation_error = 'json_validate_failed' in error_lower or 'failed to validate json' in error_lower
                is_rate_limit = '429' in error_str or 'rate_limit' in error_lower

                if is_404_model or is_json_validation_error:
                    print(f"Groq model {model_name} is incompatible, trying next candidate ({error_str[:120]}).")
                    continue

                wait = retry_delay * (4 if is_rate_limit else 2) ** attempt
                print(f"Groq judge attempt {attempt+1}/{max_retries} failed on {model_name} ({error_str[:80]}). Retry in {wait}s")
                time.sleep(wait)
                break

    print("Groq judge: all retries exhausted — returning empty dict")
    return {}


def gini_coefficient(values: list) -> float:
    """Indice de Gini pour mesurer l'équilibre de prise de parole (0=équitable, 1=monopole)."""
    if not values or len(values) == 1:
        return 0.0
    arr = sorted([abs(v) for v in values])
    n = len(arr)
    cumulative = sum((i + 1) * v for i, v in enumerate(arr))
    return round((2 * cumulative) / (n * sum(arr)) - (n + 1) / n, 4)


def type_token_ratio(text: str) -> float:
    """TTR : richesse lexicale (unique_words / total_words)."""
    words = re.findall(r'\b\w+\b', text.lower())
    if not words:
        return 0.0
    return round(len(set(words)) / len(words), 4)


# ─── Prompts LLM-as-Judge (plain strings — Groq JSON mode) ──────────────────
# Note : les placeholders {key} sont remplis par build_judge_prompt().
# Les doubles accolades {{}} sont des accolades littérales dans le JSON exemple.

TRANSCRIPTION_PROMPT = """
Tu es un expert auditeur de la qualité des systèmes de transcription automatique (ASR).
Évalue la qualité technique de la transcription suivante.

TRANSCRIPTION :
{transcription}

RÈGLE POUR "explanation" :
Ne résume pas le contenu de la réunion. Donne une JUSTIFICATION CRITIQUE de tes scores (ex: commente la fluidité, la clarté lexicale, les coupures éventuelles de phrases ou les fautes de reconnaissance vocale).

Réponds UNIQUEMENT avec un objet JSON (scores de 0.0 à 1.0) :
{{"fluency": <score>, "completeness": <score>, "coherence": <score>, "overall_quality": <score>, "explanation": "<critique évaluative de la qualité de transcription>"}}
"""

SUMMARY_PROMPT = """
Tu es un expert auditeur évaluant la qualité d'un résumé automatique produit par une IA.
Compare le résumé généré par rapport à la transcription source originale.

TRANSCRIPTION (source) :
{transcription}

RÉSUMÉ GÉNÉRÉ :
{summary}

POINTS CLÉS GÉNÉRÉS :
{key_points}

DÉCISIONS GÉNÉRÉES :
{decisions}

RÈGLE STRICTE POUR "explanation" :
Ne résume JAMAIS le contenu de la réunion.
Donne uniquement une JUSTIFICATION CRITIQUE qui explique et motive tes notes :
- Le résumé est-il fidèle à la transcription ou déforme-t-il les propos ?
- Les décisions et points clés sont-ils bien extraits sans omission majeure ?
- Y a-t-il des faits inventés ?

Réponds UNIQUEMENT avec un objet JSON (scores de 0.0 à 1.0) :
{{"faithfulness": <score>, "coherence": <score>, "coverage": <score>, "conciseness": <score>, "key_points_relevance": <score>, "explanation": "<critique évaluative du résumé justifiant les notes>"}}
"""

RAG_PROMPT = """
Tu es un expert auditeur évaluant un système de Question-Réponse RAG (Retrieval-Augmented Generation).
Évalue la fidélité et la pertinence de la réponse générée par rapport à la question et aux sources documentaires extraites.

QUESTION :
{question}

CONTEXTE RÉCUPÉRÉ (sources) :
{context}

RÉPONSE GÉNÉRÉE :
{answer}

RÈGLE STRICTE POUR "explanation" :
Ne résume JAMAIS le sujet de la réunion.
Donne uniquement une JUSTIFICATION CRITIQUE de ton évaluation :
- La réponse répond-elle directement à la question posée ?
- Est-elle strictement fondée sur les sources fournies ou y a-t-il risque d'hallucination (faits inventés) ?

Réponds UNIQUEMENT avec un objet JSON (scores de 0.0 à 1.0) :
{{"context_relevance": <score>, "answer_faithfulness": <score>, "answer_relevance": <score>, "hallucination_risk": <score>, "explanation": "<critique évaluative de la réponse RAG justifiant les notes>"}}

Note : hallucination_risk = probabilité que la réponse contienne des informations absentes du contexte (0.0 = aucune hallucination, 1.0 = totalement inventé).
"""

# ─── Scorers par catégorie ────────────────────────────────────────────────────

def score_transcription(job_data: dict) -> dict:
    """
    KPIs de transcription :
    - LLM-as-judge (fluency, completeness, coherence, overall_quality)
    - TTR (Type-Token Ratio)
    - Durée audio et nombre de speakers
    """
    transcription = job_data.get('transcription', '')
    duration = safe_float(job_data.get('duration'))  # durée audio en secondes
    processing_time = safe_float(job_data.get('processingTime'))  # temps traitement
    speakers = job_data.get('speakers', [])

    if not transcription or len(transcription.strip()) < 20:
        return {'error': 'Transcription trop courte pour être évaluée'}

    scores = {}

    # TTR - richesse lexicale
    scores['ttr'] = type_token_ratio(transcription)

    # RTF (Real-Time Factor) - seulement si durée disponible
    if duration > 0 and processing_time > 0:
        scores['rtf'] = round(processing_time / duration, 4)
    else:
        scores['rtf'] = None

    # Nombre de speakers et durée moyenne
    scores['speakers_count'] = len(speakers) if isinstance(speakers, list) else 0

    # LLM-as-judge (Groq/LLaMA 3 — cross-family, gratuit)
    judge_result = llm_judge(
        TRANSCRIPTION_PROMPT,
        {'transcription': transcription[:6000]}
    )
    if judge_result:
        scores['llm_fluency'] = safe_float(judge_result.get('fluency'))
        scores['llm_completeness'] = safe_float(judge_result.get('completeness'))
        scores['llm_coherence'] = safe_float(judge_result.get('coherence'))
        scores['llm_overall_quality'] = safe_float(judge_result.get('overall_quality'))
        scores['llm_explanation'] = judge_result.get('explanation', '')

    return scores


def score_diarization(job_data: dict) -> dict:
    """
    KPIs de diarisation :
    - Gini coefficient (équilibre de parole)
    - Avg segment duration
    - Speaker count
    - Speaker confusion rate (fusions LLM / segments totaux)
    """
    diarization = job_data.get('diarization', [])
    if isinstance(diarization, str):
        try:
            diarization = json.loads(diarization)
        except Exception:
            diarization = []

    if not diarization:
        return {'error': 'Pas de données de diarisation'}

    scores = {}

    # Durée par speaker
    speaker_durations = {}
    segment_durations = []
    for seg in diarization:
        sp = seg.get('speaker', 'UNKNOWN')
        start = safe_float(seg.get('start', seg.get('startTime', 0)))
        end = safe_float(seg.get('end', seg.get('endTime', 0)))
        dur = end - start
        if dur > 0:
            speaker_durations[sp] = speaker_durations.get(sp, 0) + dur
            segment_durations.append(dur)

    scores['speakers_count'] = len(speaker_durations)
    scores['total_segments'] = len(diarization)
    scores['avg_segment_duration'] = round(
        sum(segment_durations) / len(segment_durations), 2
    ) if segment_durations else 0

    # Gini coefficient (0 = équitable, 1 = monopole)
    scores['speaker_balance_gini'] = gini_coefficient(list(speaker_durations.values()))

    # Speaker duration breakdown
    total_dur = sum(speaker_durations.values())
    if total_dur > 0:
        scores['speaker_ratios'] = {
            sp: round(dur / total_dur, 3)
            for sp, dur in speaker_durations.items()
        }

    return scores


def score_summary(job_data: dict) -> dict:
    """
    KPIs de résumé :
    - ROUGE-1/2/L (vs transcription)
    - Mistral cosine similarity (sémantique)
    - Compression ratio
    - LLM-as-judge (faithfulness, coherence, coverage, key_points_relevance)
    """
    transcription = job_data.get('transcription', '')
    summary_raw = job_data.get('summary', '')

    if isinstance(summary_raw, str):
        try:
            summary_data = json.loads(summary_raw)
        except Exception:
            summary_data = {}
    else:
        summary_data = summary_raw or {}

    summary_text = summary_data.get('summary', '')
    key_points = summary_data.get('key_points', [])
    decisions = summary_data.get('decisions', [])
    action_items = summary_data.get('action_items', [])

    if not summary_text or not transcription:
        return {'error': 'Données insuffisantes pour le scoring du résumé'}

    scores = {}

    # ROUGE scores (résumé vs transcription)
    try:
        rouge_scores = rouge.score(transcription[:10000], summary_text)
        scores['rouge1_f'] = round(rouge_scores['rouge1'].fmeasure, 4)
        scores['rouge2_f'] = round(rouge_scores['rouge2'].fmeasure, 4)
        scores['rougeL_f'] = round(rouge_scores['rougeL'].fmeasure, 4)
        scores['rouge1_precision'] = round(rouge_scores['rouge1'].precision, 4)
        scores['rouge1_recall'] = round(rouge_scores['rouge1'].recall, 4)
    except Exception as e:
        print(f"ROUGE error: {e}")

    # Mistral cosine similarity (remplace BERTScore)
    scores['semantic_similarity'] = mistral_similarity(transcription[:3000], summary_text)

    # Compression ratio
    if len(transcription) > 0:
        scores['compression_ratio'] = round(len(summary_text) / len(transcription), 4)

    # Stats structurelles
    scores['key_points_count'] = len(key_points)
    scores['decisions_count'] = len(decisions)
    scores['action_items_count'] = len(action_items)

    # LLM-as-judge (Groq/LLaMA 3 — cross-family, gratuit)
    judge_result = llm_judge(
        SUMMARY_PROMPT,
        {
            'transcription': transcription[:4000],
            'summary': summary_text,
            'key_points': json.dumps(key_points, ensure_ascii=False),
            'decisions': json.dumps(decisions, ensure_ascii=False)
        }
    )
    if judge_result:
        scores['llm_faithfulness'] = safe_float(judge_result.get('faithfulness'))
        scores['llm_coherence'] = safe_float(judge_result.get('coherence'))
        scores['llm_coverage'] = safe_float(judge_result.get('coverage'))
        scores['llm_conciseness'] = safe_float(judge_result.get('conciseness'))
        scores['llm_key_points_relevance'] = safe_float(judge_result.get('key_points_relevance'))
        scores['llm_explanation'] = judge_result.get('explanation', '')

    return scores


def score_rag(job_data: dict) -> dict:
    """
    KPIs RAG (RAGAS-inspired) :
    - Context relevance (cosine similarity question/sources)
    - Answer faithfulness (LLM-judge)
    - Answer relevance (LLM-judge)
    - Hallucination risk (LLM-judge)
    - Latency
    """
    question = job_data.get('question', '')
    answer = job_data.get('answer', '')
    sources = job_data.get('sources', [])
    latency_ms = safe_float(job_data.get('latencyMs', 0))

    if not question or not answer:
        return {'error': 'Données insuffisantes pour le scoring RAG'}

    scores = {}
    scores['latency_ms'] = latency_ms
    scores['sources_count'] = len(sources)

    # Context text (concaténation des sources)
    context_texts = []
    for src in sources[:10]:  # Limiter
        if isinstance(src, dict):
            page_content = src.get('page_content', '') or src.get('content', '')
            if page_content:
                context_texts.append(page_content)
    context_text = '\n'.join(context_texts)

    # Context relevance via cosine similarity (question vs contexte)
    if context_text:
        scores['context_relevance'] = mistral_similarity(question, context_text[:3000])
    else:
        scores['context_relevance'] = 0.0

    # LLM-as-judge (Groq/LLaMA 3 — cross-family, gratuit)
    if context_text:
        judge_result = llm_judge(
            RAG_PROMPT,
            {
                'question': question,
                'context': context_text[:4000],
                'answer': answer[:2000]
            }
        )
        if judge_result:
            scores['llm_context_relevance'] = safe_float(judge_result.get('context_relevance'))
            scores['llm_answer_faithfulness'] = safe_float(judge_result.get('answer_faithfulness'))
            scores['llm_answer_relevance'] = safe_float(judge_result.get('answer_relevance'))
            scores['llm_hallucination_risk'] = safe_float(judge_result.get('hallucination_risk'))
            scores['llm_explanation'] = judge_result.get('explanation', '')

    return scores


# ─── Dispatcher ───────────────────────────────────────────────────────────────

def process_scoring_job(job_data: dict):
    scoring_type = job_data.get('type')  # 'transcription' | 'summary' | 'rag'
    recording_id = job_data.get('recordingId')
    chat_id = job_data.get('chatId')

    print(f"[Scoring] Processing {scoring_type} for recording={recording_id} chat={chat_id}")
    start = time.time()

    scores_data = {
        'type': scoring_type,
        'recordingId': recording_id,
        'chatId': chat_id,
        'scores': {},
        'computedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    }

    if scoring_type == 'transcription':
        scores_data['scores']['transcription'] = score_transcription(job_data)
        scores_data['scores']['diarization'] = score_diarization(job_data)
        tr = scores_data['scores']['transcription']
        di = scores_data['scores']['diarization']
        print(f"[Scoring] 📊 Transcription Scores: Overall Quality={tr.get('llm_overall_quality')}, Fluency={tr.get('llm_fluency')}, TTR={tr.get('ttr')}, Speakers={di.get('speakers_count')}")

    elif scoring_type == 'summary':
        scores_data['scores']['summary'] = score_summary(job_data)
        su = scores_data['scores']['summary']
        print(f"[Scoring] 📊 Summary Scores: Faithfulness={su.get('llm_faithfulness')}, Coherence={su.get('llm_coherence')}, ROUGE-L={su.get('rougeL_f')}, SemanticSim={su.get('semantic_similarity')}")

    elif scoring_type == 'rag':
        scores_data['scores']['rag'] = score_rag(job_data)
        ra = scores_data['scores']['rag']
        print(f"[Scoring] 📊 RAG Scores:")
        print(f"          - Context Relevance: {ra.get('context_relevance')}")
        print(f"          - Faithfulness:      {ra.get('llm_answer_faithfulness')}")
        print(f"          - Answer Relevance:  {ra.get('llm_answer_relevance')}")
        print(f"          - Hallucination:     {ra.get('llm_hallucination_risk')}")
        print(f"          - Latency:           {ra.get('latency_ms')} ms")
        if ra.get('llm_explanation'):
            print(f"          - Explanation:       {ra.get('llm_explanation')}")

    scores_data['computationDurationMs'] = round((time.time() - start) * 1000)

    # Envoyer à NestJS
    try:
        resp = requests.post(
            f"{NESTJS_API_URL}/scoring",
            json=scores_data,
            timeout=30
        )
        print(f"[Scoring] Saved → NestJS responded {resp.status_code}")
    except Exception as e:
        print(f"[Scoring] Failed to save to NestJS: {e}")


# ─── Main Loop ────────────────────────────────────────────────────────────────

def main():
    print("Scoring Worker started (Mistral AI — ROUGE + LLM-as-judge + Mistral Embeddings)")

    while True:
        try:
            job = redis_client.blpop('bull:scoring:wait', timeout=5)

            if job:
                _, job_id = job
                job_data_raw = redis_client.hget(f'bull:scoring:{job_id}', 'data')

                if job_data_raw:
                    job_data = json.loads(job_data_raw)
                    process_scoring_job(job_data)
                    time.sleep(1)  # Étaler les requêtes Mistral

        except KeyboardInterrupt:
            print("Scoring Worker stopped")
            break
        except Exception as e:
            print(f"Scoring Worker loop error: {e}")
            time.sleep(2)


if __name__ == '__main__':
    main()
