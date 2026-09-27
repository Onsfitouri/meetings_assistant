# ── Étape 1 : Obtenir les binaires statiques FFmpeg (30MB, sans dépendances système) ──
FROM mwader/static-ffmpeg:6.1 AS ffmpeg

# ── Étape 2 : Installation des dépendances Python (wheels pré-compilés) ────────
FROM python:3.11-slim AS builder

WORKDIR /app

RUN pip install --upgrade pip setuptools wheel

COPY requirements.txt .
RUN pip install --no-cache-dir --timeout 1000 -r requirements.txt

# ── Étape 3 : Image finale d'exécution (légère et rapide) ────────────────────
FROM python:3.11-slim AS runner

WORKDIR /app

# Seulement libsndfile1 (3.9MB, prend 3 secondes sans crash réseau)
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

# Copier ffmpeg et ffprobe statiques directement
COPY --from=ffmpeg /ffmpeg /usr/local/bin/
COPY --from=ffmpeg /ffprobe /usr/local/bin/

# Copier les packages Python compilés
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Copier le code applicatif
COPY . .

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

CMD ["python", "transcription_worker.py"]