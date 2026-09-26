# ── Stage 1 : Build (compile TypeScript) ──────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

# Copier package.json en premier pour profiter du cache Docker
COPY package*.json ./

# Installer TOUTES les dépendances (y compris dev pour TypeScript/NestJS CLI)
RUN npm ci --include=dev

# Copier le source et compiler
COPY . .
RUN npm run build

# ── Stage 2 : Production (image finale légère) ────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

# Copier uniquement package.json pour réinstaller les deps de production
COPY package*.json ./

# Installer UNIQUEMENT les dépendances de production (exclut TypeScript, Jest, etc.)
# Réduit node_modules de ~500MB → ~150MB
RUN npm ci --omit=dev

# Copier le build compilé depuis le stage précédent
COPY --from=builder /app/dist ./dist

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/main.js"]