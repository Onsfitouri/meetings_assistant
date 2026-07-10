import time
import requests
import os
import sys
from dotenv import load_dotenv
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

load_dotenv()

ZOOM_FOLDER = os.getenv('ZOOM_RECORDINGS_PATH', '')
API_URL = f"{os.getenv('NESTJS_API_URL', 'http://localhost:3000')}/integrations/zoom/watcher-upload"
SECRET_KEY = os.getenv('ZOOM_WATCHER_SECRET', '')

if not ZOOM_FOLDER or not os.path.exists(ZOOM_FOLDER):
    print(f"Erreur: Le dossier Zoom configuré n'existe pas : '{ZOOM_FOLDER}'")
    print("Veuillez configurer ZOOM_RECORDINGS_PATH dans votre fichier .env")
    sys.exit(1)

if not SECRET_KEY:
    print("Erreur: ZOOM_WATCHER_SECRET non configuré dans le fichier .env")
    sys.exit(1)

class ZoomHandler(FileSystemEventHandler):
    def on_created(self, event):
        print(f"[DEBUG] Création détectée : {event.src_path}")
        self.process_file(event.src_path)

    def on_modified(self, event):
        # print(f"[DEBUG] Modification détectée : {event.src_path}") # Commenté pour éviter le spam, mais dé-commentable si besoin
        self.process_file(event.src_path)

    def process_file(self, file_path):
        # On s'intéresse aux fichiers vidéo complets (mp4) au lieu de l'audio seul (m4a) pour avoir le replay visuel !
        if file_path.endswith(".mp4") and not file_path.endswith(".processed"):
            print(f"\n[DETECTED] Nouveau fichier d'enregistrement Zoom : {file_path}")
            
            # Zoom met un peu de temps à écrire/convertir le fichier. 
            # On attend que la taille du fichier se stabilise (il a fini de l'écrire)
            print("Attente de la fin de l'écriture du fichier par Zoom...")
            last_size = -1
            stable_count = 0
            
            while stable_count < 3: # 3 vérifications stables consécutives
                try:
                    current_size = os.path.getsize(file_path)
                    if current_size == last_size and current_size > 0:
                        stable_count += 1
                    else:
                        stable_count = 0
                    last_size = current_size
                except Exception:
                    pass
                time.sleep(2)

            print(f"Le fichier est prêt (Taille: {last_size / (1024*1024):.2f} MB). Préparation de l'envoi...")
            
            # Extraire le nom du dossier parent comme titre de la réunion
            parent_dir = os.path.basename(os.path.dirname(file_path))
            title = f"Zoom: {parent_dir}"
            
            # Chercher un fichier texte (chat) dans le même dossier
            chat_content = ""
            parent_folder = os.path.dirname(file_path)
            for f_name in os.listdir(parent_folder):
                if f_name.endswith(".txt") and ("chat" in f_name.lower()):
                    chat_path = os.path.join(parent_folder, f_name)
                    try:
                        with open(chat_path, 'r', encoding='utf-8') as cf:
                            chat_content = cf.read()
                        print(f"📄 Fichier chat trouvé : {f_name} ({len(chat_content)} caractères)")
                    except Exception as e:
                        print(f"⚠️ Impossible de lire le fichier chat {f_name} : {e}")
                    break

            try:
                with open(file_path, 'rb') as f:
                    print(f"Envoi du fichier au backend BinitNS ({API_URL})...")
                    response = requests.post(
                        API_URL, 
                        headers={"x-zoom-secret": SECRET_KEY},
                        data={"title": title, "chat_text": chat_content},
                        files={"file": f}
                    )
                
                if response.status_code in [200, 201]:
                    print(f"✅ SUCCÈS ! Fichier envoyé. Le pipeline IA a démarré. (Réponse: {response.json()})")
                    # Pour éviter de renvoyer le même fichier si modifié à nouveau
                    new_path = file_path + ".processed"
                    try:
                        os.rename(file_path, new_path)
                    except Exception as e:
                        print(f"Note: Impossible de renommer le fichier pour marquer comme traité : {e}")
                else:
                    print(f"❌ ERREUR lors de l'envoi. Code: {response.status_code}, Réponse: {response.text}")
                    
            except Exception as e:
                print(f"❌ ERREUR TECHNIQUE lors de la requête: {e}")

print("=========================================================")
print("🚀 BinitNS - Zoom AI Watcher Démarré")
print(f"📁 Dossier surveillé : {ZOOM_FOLDER}")
print(f"🔗 URL API Backend   : {API_URL}")
print("=========================================================")
print("En attente de nouveaux enregistrements Zoom locaux...\n")

observer = Observer()
observer.schedule(ZoomHandler(), ZOOM_FOLDER, recursive=True)
observer.start()

try:
    while True:
        time.sleep(1)
except KeyboardInterrupt:
    observer.stop()
observer.join()
