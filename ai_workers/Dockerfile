# On utilise une version 'bullseye' plus stable et complète que 'slim' pour éviter les erreurs de compilation
FROM python:3.11-bullseye

WORKDIR /app

# 1. Installer les dépendances système (Audio + Compilation)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libsndfile1 \
    build-essential \
    git \
    && rm -rf /var/lib/apt/lists/*

# 2. Mettre à jour pip
RUN pip install --upgrade pip setuptools wheel

# 3. Installer les dépendances Python
COPY requirements.txt .
# On augmente le timeout car le téléchargement de torch peut être long
RUN pip install --no-cache-dir --timeout 1000 -r requirements.txt

# 4. Copier le code
COPY . .

CMD ["python", "transcription_worker.py"]