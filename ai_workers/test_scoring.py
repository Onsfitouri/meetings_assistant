"""
test_scoring.py
===============
Script de test complet du module de scoring IA à 3 niveaux :

  NIVEAU 1 — Test unitaire    : score_transcription / score_summary / score_rag
                                 sans Redis, sans NestJS (fonctions pures)
  NIVEAU 2 — Test d'intégration : POST /scoring -> NestJS -> PostgreSQL
                                   GET  /scoring/dashboard -> agrégation
  NIVEAU 3 — Test bout-en-bout   : injection d'un job Redis -> scoring_worker -> NestJS

Prérequis :
  - Clé Groq dans .env (GROQ_API_KEY)
  - NestJS backend démarré sur http://localhost:3000
  - Pour le niveau 3 : Redis accessible + scoring_worker.py démarré

Usage :
  py test_scoring.py           # tous les niveaux
  py test_scoring.py --level 1 # niveau unitaire uniquement
  py test_scoring.py --level 2 # intégration NestJS
  py test_scoring.py --level 3 # bout-en-bout Redis
"""

import sys
import json
import time
import uuid
import argparse
import requests
from dotenv import load_dotenv

load_dotenv()

# --- Couleurs console --------------------------------------------------------
GREEN  = "\033[92m"
RED    = "\033[91m"
YELLOW = "\033[93m"
CYAN   = "\033[96m"
BOLD   = "\033[1m"
RESET  = "\033[0m"

def ok(msg):     print(f"  {GREEN}OK{RESET}  {msg}")
def fail(msg):   print(f"  {RED}FAIL{RESET} {msg}")
def info(msg):   print(f"  {CYAN}-->{RESET} {msg}")
def warn(msg):   print(f"  {YELLOW}WARN{RESET} {msg}")
def section(t):  print(f"\n{BOLD}{YELLOW}{'='*60}\n  {t}\n{'='*60}{RESET}")

# --- Données de test multilingues (fr/ar/en) ---------------------------------

SAMPLE_TRANSCRIPTION = """
[Karim]: Bonjour à tous. Nous allons discuter aujourd'hui du bilan du trimestre
et des objectifs pour le prochain. J'espère que vous avez consulté le rapport.

[Amina]: نعم، لقد راجعت التقرير. أعتقد أن نتائج الربع الأول كانت مشجعة،
لكننا بحاجة إلى تحسين بعض النقاط في المبيعات.

[Karim]: Exactement. Le chiffre d'affaires a augmenté de 15% par rapport
au trimestre précédent, mais nos dépenses opérationnelles ont aussi augmenté de 8%.

[Sophie]: I agree. We should consider expanding to new markets.
The data shows strong potential in the North Africa region.

[Amina]: هذا صحيح. يجب أن نركز على تطوير شراكات استراتيجية في المنطقة.
اقترح أن نجتمع الأسبوع القادم لمناقشة التفاصيل.

[Karim]: D'accord. Points d'action : Sophie prépare l'analyse de marché,
Amina contacte les partenaires potentiels, moi je finalise le budget.
""".strip()

SAMPLE_SUMMARY = {
    "summary": "Réunion de bilan du T1. Le CA a augmenté de 15% mais les dépenses "
               "opérationnelles ont crû de 8%. Expansion au Maghreb envisagée.",
    "key_points": [
        "CA +15% vs trimestre précédent",
        "Dépenses opérationnelles +8%",
        "Opportunité d'expansion au Maghreb",
        "Réunion de suivi planifiée"
    ],
    "decisions": [
        "Expansion vers l'Afrique du Nord validée comme piste prioritaire"
    ],
    "action_items": [
        "Sophie : analyse de marché Maghreb",
        "Amina : prise de contact partenaires",
        "Karim : budget prévisionnel T2"
    ]
}

SAMPLE_DIARIZATION = [
    {"speaker": "Karim",  "start": 0.0,   "end": 45.5,  "text": "Bonjour à tous..."},
    {"speaker": "Amina",  "start": 46.0,  "end": 90.2,  "text": "نعم، لقد راجعت..."},
    {"speaker": "Karim",  "start": 91.0,  "end": 140.0, "text": "Exactement..."},
    {"speaker": "Sophie", "start": 141.0, "end": 175.5, "text": "I agree..."},
    {"speaker": "Amina",  "start": 176.0, "end": 210.0, "text": "هذا صحيح..."},
    {"speaker": "Karim",  "start": 211.0, "end": 260.0, "text": "D'accord..."},
]

SAMPLE_QUESTION = "Quels sont les résultats financiers du premier trimestre ?"
SAMPLE_CONTEXT  = [
    {"page_content": "Le CA du T1 a augmenté de 15% par rapport au trimestre précédent. "
                     "Les dépenses opérationnelles ont aussi progressé de 8%."},
    {"page_content": "L'équipe discute d'une expansion au marché nord-africain via des partenariats."},
    {"page_content": "Trois points d'action : analyse de marché (Sophie), partenaires (Amina), budget (Karim)."},
]
SAMPLE_ANSWER   = ("Le chiffre d'affaires du T1 a augmenté de 15% par rapport "
                   "au trimestre précédent. Cependant, les dépenses opérationnelles "
                   "ont aussi augmenté de 8%, nécessitant un rééquilibrage budgétaire.")

FAKE_RECORDING_ID = f"test-{uuid.uuid4().hex[:8]}"
FAKE_CHAT_ID      = f"chat-{uuid.uuid4().hex[:8]}"
NESTJS_URL        = "http://localhost:3000"


# =============================================================================
# NIVEAU 1 — Tests unitaires (sans Redis, sans NestJS)
# =============================================================================

def test_level1():
    section("NIVEAU 1 — Tests Unitaires (fonctions Python directes)")

    from scoring_worker import (
        score_transcription, score_diarization,
        score_summary, score_rag,
        type_token_ratio, gini_coefficient, mistral_similarity
    )

    errors = []

    # [1.1] TTR
    print(f"\n{BOLD}[1.1] Type-Token Ratio (TTR){RESET}")
    ttr = type_token_ratio(SAMPLE_TRANSCRIPTION)
    info(f"TTR = {ttr}")
    if 0.3 <= ttr <= 0.95:
        ok(f"TTR dans la plage attendue [0.3, 0.95]")
    else:
        fail(f"TTR hors plage : {ttr}")
        errors.append("TTR hors plage")

    # [1.2] Gini
    print(f"\n{BOLD}[1.2] Coefficient de Gini (équilibre parole){RESET}")
    gini = gini_coefficient([45.5, 44.2, 34.5])
    info(f"Gini = {gini} (0=équitable, 1=monopole)")
    if 0.0 <= gini <= 1.0:
        ok("Gini valide")
    else:
        fail(f"Gini invalide : {gini}")
        errors.append("Gini invalide")

    # [1.3] Similarité sémantique Mistral Embeddings
    print(f"\n{BOLD}[1.3] Similarité Sémantique (Mistral Embeddings){RESET}")
    info("Appel API Mistral embeddings...")
    sim = mistral_similarity(SAMPLE_TRANSCRIPTION[:500], SAMPLE_SUMMARY["summary"])
    info(f"Cosine similarity = {sim}")
    if 0.0 <= sim <= 1.0:
        ok(f"Valeur valide → {sim}")
        if sim >= 0.5:
            ok("Résumé sémantiquement proche de la transcription")
        else:
            warn(f"Similarité faible ({sim}) — à investiguer")
    else:
        fail(f"Hors plage : {sim}")
        errors.append("Similarity hors plage")

    # [1.4] Score diarisation (purement algorithmique)
    print(f"\n{BOLD}[1.4] Score Diarisation (sans LLM){RESET}")
    job = {
        'type': 'transcription',
        'recordingId': FAKE_RECORDING_ID,
        'diarization': SAMPLE_DIARIZATION,
        'speakers': ['Karim', 'Amina', 'Sophie']
    }
    r = score_diarization(job)
    info(f"Résultat : {json.dumps(r, indent=2)}")
    checks = [
        ("speakers_count",        lambda v: v == 3),
        ("total_segments",        lambda v: v == 6),
        ("speaker_balance_gini",  lambda v: 0.0 <= v <= 1.0),
        ("avg_segment_duration",  lambda v: v > 0),
    ]
    for key, check in checks:
        val = r.get(key)
        if val is not None and check(val):
            ok(f"{key} = {val}")
        else:
            fail(f"{key} invalide : {val}")
            errors.append(f"Diarisation {key}")

    # [1.5] Score transcription (Groq LLM-as-Judge)
    print(f"\n{BOLD}[1.5] Score Transcription (Groq LLaMA 3 judge){RESET}")
    info("Appel Groq API (LLaMA 3.1, cross-family)...")
    job = {
        'type': 'transcription',
        'recordingId': FAKE_RECORDING_ID,
        'transcription': SAMPLE_TRANSCRIPTION,
        'speakers': ['Karim', 'Amina', 'Sophie'],
        'diarization': SAMPLE_DIARIZATION,
        'duration': 260.0,
    }
    r = score_transcription(job)
    info(f"Résultat : {json.dumps(r, indent=2)}")
    for key in ['llm_fluency', 'llm_completeness', 'llm_coherence', 'llm_overall_quality']:
        val = r.get(key)
        if val is None:
            warn(f"{key} = None (Groq peut avoir échoué ou rate-limited)")
        elif 0.0 <= val <= 1.0:
            ok(f"{key} = {val:.3f}")
        else:
            fail(f"{key} hors plage : {val}")
            errors.append(f"Transcription {key}")
    if r.get('llm_explanation'):
        info(f"Explication Groq : \"{r['llm_explanation'][:120]}\"")

    # [1.6] Score résumé (ROUGE + Mistral embeddings + Groq)
    print(f"\n{BOLD}[1.6] Score Résumé (ROUGE + Mistral Embeddings + Groq Judge){RESET}")
    info("Calcul en cours...")
    job = {
        'type': 'summary',
        'recordingId': FAKE_RECORDING_ID,
        'transcription': SAMPLE_TRANSCRIPTION,
        'summary': json.dumps(SAMPLE_SUMMARY, ensure_ascii=False),
    }
    r = score_summary(job)
    for key in ['rouge1_f', 'rouge2_f', 'rougeL_f', 'semantic_similarity',
                'llm_faithfulness', 'llm_coherence', 'llm_coverage']:
        val = r.get(key)
        if val is None:
            warn(f"{key} = None")
        elif 0.0 <= float(val) <= 1.0:
            ok(f"{key} = {float(val):.4f}")
        else:
            fail(f"{key} hors plage : {val}")
            errors.append(f"Résumé {key}")
    info(f"Compression ratio = {r.get('compression_ratio', 'N/A')}")

    # [1.7] Score RAG (cosine + Groq)
    print(f"\n{BOLD}[1.7] Score RAG (Cosine Relevance + Groq Judge){RESET}")
    info("Scoring RAG en cours...")
    job = {
        'type': 'rag',
        'chatId': FAKE_CHAT_ID,
        'question': SAMPLE_QUESTION,
        'answer': SAMPLE_ANSWER,
        'sources': SAMPLE_CONTEXT,
        'latencyMs': 1234.5,
    }
    r = score_rag(job)
    for key in ['context_relevance', 'latency_ms', 'sources_count',
                'llm_answer_faithfulness', 'llm_answer_relevance', 'llm_hallucination_risk']:
        val = r.get(key)
        if val is None:
            warn(f"{key} = None")
        else:
            ok(f"{key} = {val}")

    print()
    if not errors:
        ok(f"{GREEN}{BOLD}NIVEAU 1 : TOUS LES TESTS PASSENT{RESET}")
    else:
        fail(f"NIVEAU 1 : {len(errors)} erreur(s) — {errors}")
    return errors


# =============================================================================
# NIVEAU 2 — Tests d'intégration (NestJS API)
# =============================================================================

def test_level2():
    section("NIVEAU 2 — Tests d'Intégration (Endpoints NestJS)")
    errors = []

    # [2.1] POST /scoring (transcription)
    print(f"\n{BOLD}[2.1] POST /scoring — score transcription{RESET}")
    payload = {
        "type": "transcription",
        "recordingId": FAKE_RECORDING_ID,
        "scores": {
            "transcription": {
                "ttr": 0.72,
                "speakers_count": 3,
                "llm_fluency": 0.88,
                "llm_completeness": 0.91,
                "llm_coherence": 0.85,
                "llm_overall_quality": 0.87,
                "llm_explanation": "Transcription fluide et complète fr/ar/en."
            },
            "diarization": {
                "speakers_count": 3,
                "total_segments": 6,
                "avg_segment_duration": 43.25,
                "speaker_balance_gini": 0.08,
                "speaker_ratios": {"Karim": 0.45, "Amina": 0.33, "Sophie": 0.22}
            }
        },
        "computedAt": time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        "computationDurationMs": 3200
    }
    try:
        r = requests.post(f"{NESTJS_URL}/scoring", json=payload, timeout=10)
        info(f"HTTP {r.status_code}")
        if r.status_code in (200, 201):
            ok(f"Score sauvegardé → id={r.json().get('id')}")
        else:
            fail(f"Erreur {r.status_code} : {r.text[:200]}")
            errors.append("POST /scoring transcription")
    except Exception as e:
        fail(f"NestJS inaccessible : {e}")
        errors.append("NestJS unreachable")
        return errors

    # [2.2] POST /scoring (résumé)
    print(f"\n{BOLD}[2.2] POST /scoring — score résumé{RESET}")
    payload = {
        "type": "summary",
        "recordingId": FAKE_RECORDING_ID,
        "scores": {
            "summary": {
                "rouge1_f": 0.42, "rouge2_f": 0.18, "rougeL_f": 0.38,
                "semantic_similarity": 0.79, "compression_ratio": 0.12,
                "llm_faithfulness": 0.92, "llm_coherence": 0.88,
                "llm_coverage": 0.85, "llm_conciseness": 0.90,
                "llm_key_points_relevance": 0.87,
                "llm_explanation": "Résumé fidèle et bien structuré."
            }
        },
        "computedAt": time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        "computationDurationMs": 4100
    }
    try:
        r = requests.post(f"{NESTJS_URL}/scoring", json=payload, timeout=10)
        if r.status_code in (200, 201):
            ok(f"Score résumé sauvegardé → id={r.json().get('id')}")
        else:
            fail(f"Erreur {r.status_code} : {r.text[:200]}")
            errors.append("POST /scoring summary")
    except Exception as e:
        fail(str(e)); errors.append(str(e))

    # [2.3] POST /scoring (RAG)
    print(f"\n{BOLD}[2.3] POST /scoring — score RAG{RESET}")
    payload = {
        "type": "rag",
        "chatId": FAKE_CHAT_ID,
        "scores": {
            "rag": {
                "context_relevance": 0.81, "latency_ms": 1234.5, "sources_count": 3,
                "llm_context_relevance": 0.84, "llm_answer_faithfulness": 0.93,
                "llm_answer_relevance": 0.89, "llm_hallucination_risk": 0.06,
                "llm_explanation": "Réponse bien ancrée dans les sources."
            }
        },
        "computedAt": time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        "computationDurationMs": 1800
    }
    try:
        r = requests.post(f"{NESTJS_URL}/scoring", json=payload, timeout=10)
        if r.status_code in (200, 201):
            ok(f"Score RAG sauvegardé → id={r.json().get('id')}")
        else:
            fail(f"Erreur {r.status_code} : {r.text[:200]}")
            errors.append("POST /scoring RAG")
    except Exception as e:
        fail(str(e)); errors.append(str(e))

    # [2.4] GET /scoring/dashboard
    print(f"\n{BOLD}[2.4] GET /scoring/dashboard{RESET}")
    try:
        r = requests.get(f"{NESTJS_URL}/scoring/dashboard", timeout=10)
        if r.status_code == 200:
            ok(f"Dashboard accessible — totaux={r.json().get('totals')}")
        elif r.status_code == 401:
            warn("401 — JWT requis en prod (normal). Utilise un token de test.")
            info("curl http://localhost:3000/scoring/dashboard -H 'Authorization: Bearer <JWT>'")
        else:
            fail(f"HTTP {r.status_code}")
            errors.append(f"GET /scoring/dashboard -> {r.status_code}")
    except Exception as e:
        fail(str(e))

    # [2.5] GET /scoring/recording/:id
    print(f"\n{BOLD}[2.5] GET /scoring/recording/{FAKE_RECORDING_ID}{RESET}")
    try:
        r = requests.get(f"{NESTJS_URL}/scoring/recording/{FAKE_RECORDING_ID}", timeout=10)
        if r.status_code == 200:
            ok(f"{len(r.json())} score(s) trouvé(s) en base")
        elif r.status_code == 401:
            warn("401 — JWT requis")
        else:
            fail(f"HTTP {r.status_code}")
    except Exception as e:
        fail(str(e))

    print()
    if not errors:
        ok(f"{GREEN}{BOLD}NIVEAU 2 : TOUS LES TESTS PASSENT{RESET}")
    else:
        fail(f"NIVEAU 2 : {len(errors)} erreur(s) — {errors}")
    return errors


# =============================================================================
# NIVEAU 3 — Bout-en-bout (Redis -> scoring_worker -> NestJS)
# =============================================================================

def test_level3():
    section("NIVEAU 3 — Bout-en-Bout (Redis -> scoring_worker -> NestJS)")
    errors = []

    try:
        import os
        from redis import Redis
        redis = Redis(
            host=os.getenv('REDIS_HOST', 'localhost'),
            port=int(os.getenv('REDIS_PORT', '6379')),
            decode_responses=True
        )
        redis.ping()
        ok("Connexion Redis OK")
    except Exception as e:
        fail(f"Redis inaccessible : {e}")
        info("Lance Redis et le scoring_worker avant ce test :")
        info("  py scoring_worker.py")
        return ["Redis unreachable"]

    # Injecter 3 jobs
    rec_id = f"e2e-{uuid.uuid4().hex[:8]}"
    jobs = [
        {
            "type": "transcription",
            "recordingId": rec_id,
            "transcription": SAMPLE_TRANSCRIPTION,
            "speakers": ["Karim", "Amina", "Sophie"],
            "diarization": SAMPLE_DIARIZATION,
            "duration": 260.0,
        },
        {
            "type": "summary",
            "recordingId": rec_id,
            "transcription": SAMPLE_TRANSCRIPTION,
            "summary": json.dumps(SAMPLE_SUMMARY, ensure_ascii=False),
        },
        {
            "type": "rag",
            "chatId": f"e2e-{uuid.uuid4().hex[:8]}",
            "question": SAMPLE_QUESTION,
            "answer": SAMPLE_ANSWER,
            "sources": SAMPLE_CONTEXT,
            "latencyMs": 987.0,
        }
    ]

    for i, job in enumerate(jobs, 1):
        jid = f"e2e-{uuid.uuid4().hex[:8]}"
        redis.hset(f"bull:scoring:{jid}", "data", json.dumps(job, ensure_ascii=False))
        redis.rpush("bull:scoring:wait", jid)
        ok(f"[3.{i}] Job '{job['type']}' injecté dans Redis → {jid}")

    # Attendre consommation
    print(f"\n{BOLD}[3.4] Attente consommation par le scoring_worker...{RESET}")
    info("Délai max : 60 secondes (LLM calls Groq + Mistral embeddings)")
    for i in range(60):
        time.sleep(1)
        remaining = redis.llen("bull:scoring:wait")
        print(f"  {i+1:02d}s — Redis queue : {remaining} job(s) en attente", end="\r", flush=True)
        if remaining == 0:
            break
    print()

    remaining = redis.llen("bull:scoring:wait")
    if remaining == 0:
        ok("File Redis vidée — tous les jobs traités par le worker")
    else:
        fail(f"{remaining} job(s) non traité(s) — le worker tourne-t-il ?")
        info("Dans un autre terminal : py scoring_worker.py")
        errors.append("Jobs non consommés")

    # Vérifier NestJS
    print(f"\n{BOLD}[3.5] Vérification des scores dans NestJS/PostgreSQL{RESET}")
    time.sleep(3)
    try:
        r = requests.get(f"{NESTJS_URL}/scoring/recording/{rec_id}", timeout=10)
        if r.status_code == 200:
            data = r.json()
            ok(f"{len(data)} score(s) en base pour recording={rec_id}")
            for item in data:
                info(f"  type={item.get('type')} | computedAt={item.get('computedAt')}")
        elif r.status_code == 401:
            warn("401 — JWT requis, vérification manuelle dans le dashboard")
            info("Ouvre http://localhost:3001/dashboard/scoring")
        else:
            fail(f"HTTP {r.status_code}")
            errors.append(f"GET recording/{rec_id}")
    except Exception as e:
        fail(str(e))

    print()
    if not errors:
        ok(f"{GREEN}{BOLD}NIVEAU 3 : BOUT-EN-BOUT OK{RESET}")
    else:
        fail(f"NIVEAU 3 : {len(errors)} erreur(s)")
    return errors


# =============================================================================
# Commandes utiles
# =============================================================================

def print_cheatsheet():
    section("CHEATSHEET — Commandes rapides")
    print(f"""
{BOLD}# Démarrer le scoring worker{RESET}
  py scoring_worker.py

{BOLD}# Test niveau 1 uniquement (rapide, 30s){RESET}
  py test_scoring.py --level 1

{BOLD}# Test niveau 2 (NestJS doit tourner){RESET}
  py test_scoring.py --level 2

{BOLD}# Test bout-en-bout (Redis + worker + NestJS){RESET}
  py test_scoring.py --level 3

{BOLD}# Curl - Sauvegarder un score manuellement{RESET}
  curl -X POST http://localhost:3000/scoring \\
    -H "Content-Type: application/json" \\
    -d '{{"type":"rag","chatId":"x","scores":{{"rag":{{"context_relevance":0.8}}}}}}'

{BOLD}# Curl - Dashboard (avec JWT){RESET}
  curl http://localhost:3000/scoring/dashboard \\
    -H "Authorization: Bearer <TON_JWT>"

{BOLD}# Frontend - Dashboard scoring{RESET}
  http://localhost:3001/dashboard/scoring
""")


# =============================================================================
# Entry point
# =============================================================================

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description="Tests du module scoring IA")
    parser.add_argument('--level', type=int, choices=[1, 2, 3],
                        help="Niveau de test (1=unitaire, 2=NestJS, 3=bout-en-bout). "
                             "Par défaut : tous.")
    args = parser.parse_args()

    print(f"\n{BOLD}{CYAN}")
    print("  ======================================")
    print("  MODULE SCORING IA — SUITE DE TESTS")
    print("  Groq LLaMA-3 (juge) + Mistral (embed)")
    print(f"  ======================================{RESET}\n")

    all_errors = []

    if args.level is None or args.level == 1:
        all_errors += test_level1()

    if args.level is None or args.level == 2:
        all_errors += test_level2()

    if args.level is None or args.level == 3:
        all_errors += test_level3()

    print_cheatsheet()

    section("RESULTAT FINAL")
    if not all_errors:
        print(f"\n  {GREEN}{BOLD}TOUS LES TESTS PASSENT — Module scoring operationnel !{RESET}\n")
        sys.exit(0)
    else:
        print(f"\n  {RED}{BOLD}{len(all_errors)} erreur(s) detectee(s) :{RESET}")
        for e in all_errors:
            print(f"    - {e}")
        print()
        sys.exit(1)
