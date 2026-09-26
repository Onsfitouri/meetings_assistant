import os
import json
import requests
from redis import Redis
from dotenv import load_dotenv

load_dotenv()

# Connexions
redis_client = Redis(
    host=os.getenv('REDIS_HOST', 'localhost'),
    port=int(os.getenv('REDIS_PORT', '6379')),
    socket_timeout=None,
    socket_connect_timeout=5,
    decode_responses=True
)

NESTJS_API_URL = os.getenv('NESTJS_API_URL', 'http://localhost:3000')

def reindex_all():
    print(f"Fetching all recordings from {NESTJS_API_URL}...")
    try:
        response = requests.get(f"{NESTJS_API_URL}/recordings")
        recordings = response.json()
    except Exception as e:
        print(f"Error fetching recordings: {e}")
        return

    print(f"Found {len(recordings)} recordings to re-index.")

    for rec in recordings:
        rec_id = rec.get('id')
        segments_raw = rec.get('diarization')
        
        if not segments_raw:
            print(f"Skipping recording {rec_id}: no segments found.")
            continue
            
        try:
            if isinstance(segments_raw, str):
                segments = json.loads(segments_raw)
            else:
                segments = segments_raw
                
            # On récupère les métadonnées de la réunion si elle existe
            meeting = rec.get('meeting')
            meeting_title = meeting.get('title') if meeting else 'Réunion sans titre'
            meeting_date = meeting.get('startTime').split('T')[0] if meeting and meeting.get('startTime') else ''
            
            # Note: participantsCount can be estimated from speakers if available
            speakers = rec.get('speakers')
            try:
                speakers_list = json.loads(speakers) if isinstance(speakers, str) else speakers
                participants_count = len(speakers_list) if speakers_list else 0
            except:
                participants_count = 0

            job_data = {
                "recordingId": rec_id,
                "segments": segments,
                "meetingTitle": meeting_title,
                "meetingDate": meeting_date,
                "participantsCount": participants_count
            }

            # On ajoute à la queue vectorize
            redis_client.rpush('bull:vectorize:wait', json.dumps({
                "id": f"reindex-{rec_id}",
                "name": "vectorize",
                "data": job_data,
                "opts": {"attempts": 3, "delay": 0},
                "timestamp": 1600000000000
            }))
            
            print(f"Successfully queued re-indexing for recording {rec_id} ({meeting_title})")
            
        except Exception as e:
            print(f"Error processing recording {rec_id}: {e}")

if __name__ == "__main__":
    reindex_all()
