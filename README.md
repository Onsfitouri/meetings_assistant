# MeetMind 🧠

> **AI-powered meeting assistant** — Enregistrez, transcrivez et résumez vos réunions automatiquement avec la puissance de l'IA.

---

## 🚀 Stack Technique

| Couche | Technologie |
|--------|-------------|
| **Frontend** | Next.js 16, React 19, TailwindCSS |
| **Backend** | NestJS 11, TypeORM, PostgreSQL |
| **IA** | Python AI Workers (Whisper, Mistral) |
| **Infrastructure** | Docker, Redis, MinIO |
| **Intégrations** | Zoom, Google Calendar, Slack |

---

## 📦 Démarrage rapide

```bash
# Cloner le repo
git clone <repo-url> meetmind
cd meetmind

# Lancer tous les services
docker-compose -f docker-compose.app.yml up -d
```

### Développement local

```bash
# Backend (port 3000)
cd backend && npm install && npm run start:dev

# Frontend (port 3001)
cd frontend && npm install && npm run dev

# AI Workers
cd ai_workers && pip install -r requirements.txt && python main.py
```

---

## ✨ Fonctionnalités

- 🎙️ **Enregistrement automatique** des réunions Zoom, Teams & Jitsi
- 📝 **Transcription** avec diarisation des locuteurs (Whisper + Mistral)
- 🤖 **Résumés IA** des points clés, décisions et actions
- 📅 **Intégration Calendrier** pour la planification automatique
- 🔔 **Notifications Slack** après chaque réunion
- 📊 **Dashboard analytique** des réunions par équipe

---

## 📁 Structure du projet

```
meetmind/
├── frontend/        # Next.js App (UI)
├── backend/         # NestJS API
├── ai_workers/      # Python AI processing
└── docker-compose.app.yml
```

---

*MeetMind — by Ons* 🌙
