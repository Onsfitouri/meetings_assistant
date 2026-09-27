# ── Build stage : compilation des dépendances ─────────────────────────────────
FROM python:3.11-slim-bullseye AS builder

WORKDIR /app

# Installer les outils de compilation + audio pour le build
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      ffmpeg \
      libsndfile1 \
      build-essential \
      git \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --upgrade pip setuptools wheel

COPY requirements.txt .
RUN pip install --no-cache-dir --timeout 1000 -r requirements.txt

# ── Runtime stage : image finale légère ───────────────────────────────────────
FROM python:3.11-slim-bullseye AS runner

WORKDIR /app

# Seulement les bibliothèques d'exécution (runtime)
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      ffmpeg \
      libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

# Copier uniquement les packages Python compilés depuis le builder
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Copier le code applicatif
COPY . .

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

CMD ["python", "transcription_worker.py"]