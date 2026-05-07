import yt_dlp
import sys
import os

def download_meeting(url):
    if not url:
        print("❌ Erreur : Veuillez fournir une URL YouTube.")
        return

    # Chemin du dossier de téléchargement
    download_dir = os.path.join(os.path.dirname(__file__), "..", "downloads")
    if not os.path.exists(download_dir):
        os.makedirs(download_dir)

    print(f"🔽 Téléchargement audio depuis : {url}")

    ydl_opts = {
        "format": "bestaudio/best",
        "postprocessors": [{
            "key": "FFmpegExtractAudio",
            "preferredcodec": "wav",
            "preferredquality": "192",
        }],
        "outtmpl": os.path.join(download_dir, "%(title)s.%(ext)s"),
        "quiet": False,
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
        print(f"✅ Audio prêt dans le dossier : {download_dir}")
    except Exception as e:
        print(f"❌ Erreur lors du téléchargement : {str(e)}")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: py scripts/download_meeting.py <URL_YOUTUBE>")
    else:
        download_meeting(sys.argv[1])
