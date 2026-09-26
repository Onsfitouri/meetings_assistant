import os, sys, json, time, argparse
import psycopg2, psycopg2.extras, requests
from dotenv import load_dotenv

load_dotenv()

DB_CONFIG = {
    "host":     os.getenv("DB_HOST",     "localhost"),
    "port":     int(os.getenv("DB_PORT", "5433")),
    "user":     os.getenv("DB_USERNAME", "postgres"),
    "password": os.getenv("DB_PASSWORD", "postgres"),
    "dbname":   os.getenv("DB_NAME",     "pfe_db"),
}
NESTJS_API_URL  = os.getenv("NESTJS_API_URL", "http://localhost:3000")
MIN_DURATION    = 120
MIN_TRANS_CHARS = 800

def get_conn():
    return psycopg2.connect(**DB_CONFIG)

def fetch_recordings(conn, limit=20):
    with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
        cur.execute("""
            SELECT r.id, r.duration, r.transcription, r.summary, r.diarization, r.speakers
            FROM recordings r
            WHERE r.status = 'completed'
              AND r.transcription IS NOT NULL
              AND LENGTH(r.transcription) > %s
              AND r.summary IS NOT NULL AND LENGTH(r.summary) > 100
              AND (r.duration IS NULL OR r.duration > %s)
            ORDER BY r.duration DESC NULLS LAST
            LIMIT %s
        """, (MIN_TRANS_CHARS, MIN_DURATION, limit))
        rows = [dict(r) for r in cur.fetchall()]
    for rec in rows:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as c2:
            c2.execute("""SELECT speaker,text,"startTime","endTime" FROM transcript_segments WHERE "recordingId"=%s ORDER BY "startTime" """, (str(rec['id']),))
            rec['segments'] = [dict(s) for s in c2.fetchall()]
    return rows

def fetch_qa_history(conn, limit=20):
    with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
        cur.execute("""SELECT id,question,answer,sources,"recordingId" FROM assistant_chats WHERE status='completed' AND answer IS NOT NULL AND LENGTH(answer)>20 AND sources IS NOT NULL AND JSONB_ARRAY_LENGTH(sources)>0 ORDER BY "createdAt" DESC LIMIT %s""", (limit,))
        rows = [dict(r) for r in cur.fetchall()]

    # Enrichir chaque source avec le texte du segment (page_content)
    # Les sources stockent seulement les metadonnees; on recupere le texte depuis transcript_segments
    for qa in rows:
        sources = qa.get('sources') or []
        if isinstance(sources, str):
            try: sources = json.loads(sources)
            except: sources = []
        enriched = []
        for src in sources:
            if isinstance(src, dict):
                rec_id = src.get('recordingId', '')
                start  = src.get('startTime', src.get('start', 0))
                end    = src.get('endTime', src.get('end', 9999999))
                # Chercher le segment correspondant
                if rec_id and (start or end):
                    with conn.cursor() as c2:
                        c2.execute("""SELECT text, speaker FROM transcript_segments
                                      WHERE "recordingId"=%s AND "startTime">=%s AND "endTime"<=%s
                                      LIMIT 1""", (str(rec_id), float(start)-0.5, float(end)+0.5))
                        seg = c2.fetchone()
                    if seg:
                        src['page_content'] = f"{seg[1]}: {seg[0]}"
                    else:
                        # Fallback: chercher le segment le plus proche
                        with conn.cursor() as c3:
                            c3.execute("""SELECT text, speaker FROM transcript_segments
                                          WHERE "recordingId"=%s
                                          ORDER BY ABS("startTime" - %s) LIMIT 1""",
                                       (str(rec_id), float(start)))
                            seg2 = c3.fetchone()
                        src['page_content'] = f"{seg2[1]}: {seg2[0]}" if seg2 else ''
                enriched.append(src)
        qa['sources'] = enriched
    return rows

def build_transcription_job(rec):
    segs = rec.get('segments') or []
    full_text = '\n'.join(f"{s.get('speaker','?')}: {s.get('text','')}" for s in segs) if segs else (rec.get('transcription') or '')
    speakers  = list({s.get('speaker','') for s in segs if s.get('speaker')})
    diarization = [{'speaker': s.get('speaker'), 'text': s.get('text'), 'start': float(s.get('startTime',0)), 'end': float(s.get('endTime',0))} for s in segs]
    return {'type':'transcription','recordingId':str(rec['id']),'transcription':full_text,'duration':float(rec.get('duration') or 0),'processingTime':0.0,'speakers':speakers,'diarization':diarization}

def build_summary_job(rec):
    segs = rec.get('segments') or []
    full_text = '\n'.join(f"{s.get('speaker','?')}: {s.get('text','')}" for s in segs) if segs else (rec.get('transcription') or '')
    return {'type':'summary','recordingId':str(rec['id']),'transcription':full_text,'summary':rec.get('summary') or '{}'}

def build_rag_job(qa):
    sources = qa.get('sources') or []
    if isinstance(sources, str):
        try: sources = json.loads(sources)
        except: sources = []
    return {'type':'rag','recordingId':str(qa.get('recordingId') or ''),'chatId':str(qa['id']),'question':qa.get('question') or '','answer':qa.get('answer') or '','sources':sources,'latencyMs':float(qa.get('latencyMs') or 0)}

def run_job(job_data):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from scoring_worker import score_transcription, score_diarization, score_summary, score_rag
    t = job_data['type']
    sd = {'type':t,'recordingId':job_data.get('recordingId'),'chatId':job_data.get('chatId'),'scores':{},'computedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
    start = time.time()
    if t == 'transcription':
        sd['scores']['transcription'] = score_transcription(job_data)
        sd['scores']['diarization']   = score_diarization(job_data)
        tr = sd['scores']['transcription']; di = sd['scores']['diarization']
        print(f"     Qualite={tr.get('llm_overall_quality',0):.2f}  Fluidite={tr.get('llm_fluency',0):.2f}  Coherence={tr.get('llm_coherence',0):.2f}  TTR={tr.get('ttr',0):.3f}  Gini={di.get('speaker_balance_gini',0):.3f}  Speakers={di.get('speakers_count',0)}")
    elif t == 'summary':
        sd['scores']['summary'] = score_summary(job_data)
        su = sd['scores']['summary']
        print(f"     Fidelite={su.get('llm_faithfulness',0):.2f}  Coherence={su.get('llm_coherence',0):.2f}  Couverture={su.get('llm_coverage',0):.2f}  ROUGE-1={su.get('rouge1_f',0):.4f}  SimSem={su.get('semantic_similarity',0):.3f}")
    elif t == 'rag':
        sd['scores']['rag'] = score_rag(job_data)
        ra = sd['scores']['rag']
        print(f"     CtxRel={ra.get('context_relevance',0):.2f}  Fidelite={ra.get('llm_answer_faithfulness',0):.2f}  Pertinence={ra.get('llm_answer_relevance',0):.2f}  Hallucin={ra.get('llm_hallucination_risk',0):.2f}  Latence={ra.get('latency_ms',0):.0f}ms")
    sd['computationDurationMs'] = round((time.time()-start)*1000)
    try:
        resp = requests.post(f"{NESTJS_API_URL}/scoring", json=sd, timeout=30)
        print(f"     -> NestJS {resp.status_code}")
    except Exception as e:
        print(f"     -> Erreur NestJS: {e}")
    return sd

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--type', choices=['transcription','summary','rag','all'], default='all')
    ap.add_argument('--limit', type=int, default=10)
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--delay', type=float, default=3.0)
    args = ap.parse_args()
    print('='*65)
    print('  MeetMind - Rescoring des reunions de qualite')
    print(f'  Type={args.type} | Limite={args.limit} | Dry-run={args.dry_run}')
    print('='*65)
    try:
        conn = get_conn()
        print(f'[OK] PostgreSQL pfe_db @ {DB_CONFIG["host"]}:{DB_CONFIG["port"]}')
    except Exception as e:
        print(f'[ERR] {e}'); sys.exit(1)

    if args.type in ('transcription','summary','all'):
        recs = fetch_recordings(conn, limit=args.limit)
        print(f'\n[*] {len(recs)} reunion(s) eligibles (duree>{MIN_DURATION}s, transcript>{MIN_TRANS_CHARS} chars)\n')
        for i, rec in enumerate(recs, 1):
            segs=rec.get('segments') or []; dur=(rec.get('duration') or 0)/60; tlen=len(rec.get('transcription') or '')
            print(f'[{i}/{len(recs)}] ID={str(rec["id"])[:8]}...  {dur:.1f}min  {tlen} chars  {len(segs)} segments')
            if args.dry_run: print('     [DRY-RUN] skipped\n'); continue
            if args.type in ('transcription','all'):
                print('  -> Transcription + Diarisation ...')
                run_job(build_transcription_job(rec)); time.sleep(args.delay)
            if args.type in ('summary','all'):
                print('  -> Resume ...')
                run_job(build_summary_job(rec)); time.sleep(args.delay)
            print()

    if args.type in ('rag','all'):
        qas = fetch_qa_history(conn, limit=args.limit)
        print(f'\n[*] {len(qas)} echange(s) RAG eligibles\n')
        for i, qa in enumerate(qas, 1):
            q=(qa.get('question') or '')[:60]; srcs=len(qa.get('sources') or [])
            print(f'[{i}/{len(qas)}] Q: {q}...  {srcs} sources')
            if args.dry_run: print('     [DRY-RUN] skipped\n'); continue
            print('  -> RAG ...'); run_job(build_rag_job(qa)); time.sleep(args.delay); print()

    conn.close()
    print('\n'+'='*65)
    if args.dry_run:
        print('  Dry-run termine - relancez sans --dry-run pour executer')
    else:
        print('  Rescoring termine!  http://localhost:3001/dashboard/scoring')
    print('='*65)

if __name__ == '__main__':
    main()
