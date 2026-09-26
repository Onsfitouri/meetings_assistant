# On utilise une version 'bullseye' plus stable et complète que 'slim' pour éviter les erreurs de compilation
FROM python:3.11-bullseye

WORKDIR /app

# 1. Installer les dépendances système (Audio + Compilation)
#    Retry 3 fois en cas d'échec réseau (exit code 100 dans buildx/WSL)
RUN for i in 1 2 3; do \
      apt-get update && \
      apt-get install -y --no-install-recommends \
        ffmpeg \
        libsndfile1 \
        build-essential \
        git \
      && rm -rf /var/lib/apt/lists/* && break \
      || (echo "apt-get failed (attempt $i), retrying in 10s..." && sleep 10); \
    done

# 2. Mettre à jour pip
RUN pip install --upgrade pip setuptools wheel

# 3. Installer les dépendances Python
COPY requirements.txt .
# On augmente le timeout car le téléchargement de torch peut être long
RUN pip install --no-cache-dir --timeout 1000 -r requirements.txt

# 4. Copier le code
COPY . .

CMD ["python", "transcription_worker.py"]