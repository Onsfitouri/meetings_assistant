# ── Build stage : compilation des dépendances ─────────────────────────────────
FROM python:3.11-slim-bullseye AS builder

WORKDIR /app

# Installer les outils de compilation + ffmpeg (uniquement pour le build)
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

# Mettre à jour pip
RUN pip install --upgrade pip setuptools wheel

# Installer les dépendances Python dans un répertoire isolé
COPY requirements.txt .
RUN pip install --no-cache-dir --timeout 1000 --prefix=/install -r requirements.txt

# ── Runtime stage : image finale légère ───────────────────────────────────────
FROM python:3.11-slim-bullseye AS runner

WORKDIR /app

# Seulement les libs runtime nécessaires (pas build-essential ni git)
RUN for i in 1 2 3; do \
      apt-get update && \
      apt-get install -y --no-install-recommends \
        ffmpeg \
        libsndfile1 \
      && rm -rf /var/lib/apt/lists/* && break \
      || (echo "apt-get failed (attempt $i), retrying in 10s..." && sleep 10); \
    done

# Copier seulement les packages Python compilés depuis le builder
COPY --from=builder /install /usr/local

# Copier le code applicatif
COPY . .

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

CMD ["python", "transcription_worker.py"]