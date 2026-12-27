# Krikbuzz Live

A real-time, mobile-first cricket match centre with live WebSocket ball streaming, over predictions, a live leaderboard, moderated fan chat, and Gemini-powered commentary, Q&A, and innings summaries.

## Tech Stack

- **Frontend:** Next.js 16 (Pages Router) + React 19 + Tailwind CSS v4 (`frontend/`, port `3001`)
- **Backend:** Node.js 22 + Express 5 + TypeScript + `ws` (`backend/`, port `3000`)
- **Database:** PostgreSQL 16 + Prisma ORM (`db/`)
- **Realtime Scaling:** Redis 7 pub/sub + Nginx reverse proxy (`nginx/`)
- **AI Service:** Python 3.12 + FastAPI + Google Gemini (`AI/`, port `8000`)

## Quick Start (Docker — Full Scaled Stack)

Runs PostgreSQL, Redis, one-shot Prisma migrations, Python AI, **2 backend instances**, Nginx load balancer, and Next.js frontend:

```bash
cp AI/.env.example AI/.env   # set GEMINI_API_KEY
docker compose up --build
```

- **Frontend:** `http://localhost:3001`
- **API & WebSocket (Nginx → `backend-1` / `backend-2`):** `http://localhost:3000`
- **AI Service Health:** `http://localhost:8000/health`

## Local Development (Without Docker)

1. **Database migrations (`db/`):**
   ```bash
   cd db
   npx prisma migrate deploy
   npx prisma generate
   ```
2. **Python AI service (`AI/`):**
   ```bash
   cd AI
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   cp .env.example .env   # set GEMINI_API_KEY
   uvicorn main:app --reload --port 8000
   ```
3. **Backend (`backend/`):**
   ```bash
   cd backend
   npm install
   npm run dev
   ```
4. **Frontend (`frontend/`):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## API & WebSocket Contract

- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` / `POST /api/auth/login` → `{ "token", "user" }` (Bearer JWT, roles `fan` / `admin`)
- `GET /api/matches` · `POST /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` · `GET /api/matches/:id/summaries`
- `WS /ws?matchId=<id>&since=<seq>` — ordered missed-ball replay + live `ball`, `commentary`, `chat`, and `innings_summary` events
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) · `GET /api/matches/:id/predictions`
- `GET /api/matches/:id/leaderboard`
- `GET /api/matches/:id/chat` · `POST /api/matches/:id/chat` `{ text }` (5 msgs / 10 s rate limit, HTTP `422` AI moderation)
- `POST /api/matches/:id/ask` `{ question }` → `{ "answer" }`
- `POST /api/matches/:id/simulate` (admin only)

## Verification

```bash
cd backend && npm test          # Jest unit & integration suites (7 suites, 20 tests)
cd backend && npm run build     # TypeScript check & build
cd frontend && npm run lint && npm run build
```

## Project Layout

- `frontend/` — Next.js Pages Router UI (`pages/`, `components/`, `lib/`, `styles/`)
- `backend/` — Express API, `ws` + Redis pub/sub hub, simulator, prediction scoring
- `AI/` — FastAPI Gemini service for ball commentary, grounded Q&A, chat moderation, innings summaries
- `db/` — Prisma schema, PostgreSQL migrations, generated client
- `nginx/` — Load balancer config across `backend-1` and `backend-2`
