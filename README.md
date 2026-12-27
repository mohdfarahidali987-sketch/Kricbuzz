# Krikbuzz Live

A real-time, mobile-first cricket match centre with live WebSocket ball streaming, over predictions, a live leaderboard, moderated fan chat, and Gemini-powered commentary, Q&A, and innings summaries.

## Tech Stack

- **Frontend:** Next.js 16 (Pages Router) + React 19 + Tailwind CSS v4 (`frontend/`, port `3001`)
- **Backend:** Node.js 22 + Express 5 + TypeScript + `ws` (`backend/`, port `3000`)
- **Database:** PostgreSQL 16 + Prisma ORM (`db/`)
- **Realtime Scaling:** Redis 7 pub/sub + Nginx reverse proxy (`nginx/`)
- **AI Service:** Python 3.12 + FastAPI + Google Gemini (`AI/`, port `8000`)

## Environment Files (`.env.example`)

Copy each `.env.example` to `.env` (or `.env.local` for frontend) and fill in your values:

- [`db/.env.example`](db/.env.example) — `DATABASE_URL`
- [`backend/.env.example`](backend/.env.example) — `PORT`, `JWT_SECRET`, `AI_SERVICE_URL`, `REDIS_URL`, `CORS_ORIGIN`, `BALL_SIMULATOR_ENABLED`
- [`AI/.env.example`](AI/.env.example) — `GEMINI_API_KEY`, `GEMINI_MODEL`, `DATABASE_URL`, `AI_PORT`
- [`frontend/.env.example`](frontend/.env.example) — `API_PROXY_TARGET`, `NEXT_PUBLIC_WS_URL`

## Quick Start (Docker — Full Scaled Stack)

Runs PostgreSQL, Redis, one-shot Prisma migrations, Python AI, **2 backend instances**, Nginx load balancer, and Next.js frontend:

```bash
cp AI/.env.example AI/.env             # set GEMINI_API_KEY
cp backend/.env.example backend/.env   # set JWT_SECRET
docker compose up --build
```

- **Frontend:** `http://localhost:3001`
- **API & WebSocket (Nginx → `backend-1` / `backend-2`):** `http://localhost:3000`
- **AI Service Health:** `http://localhost:8000/health`

## Local Development (Without Docker)

1. **Database migrations (`db/`):**
   ```bash
   cd db
   cp .env.example .env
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
   cp .env.example .env
   npm install
   npm run dev
   ```
4. **Frontend (`frontend/`):**
   ```bash
   cd frontend
   cp .env.example .env.local
   npm install
   npm run dev
   ```

## Test Logins & Admin Setup

- **Fan account:** Sign up at `/signup` or via `POST /api/auth/signup` (all signups default to `role: "fan"`).
  - Example test fan: `fan@example.com` / `password123` (register once via `/signup` on a fresh DB).
- **Admin account (for `POST /api/matches/:id/simulate`):**
  1. Sign up normally (e.g. `admin@example.com` / `password123`).
  2. Promote the user in PostgreSQL:
     ```sql
     UPDATE "User" SET role = 'admin' WHERE email = 'admin@example.com';
     ```
  3. Log in again to receive an admin JWT and unlock `+ Simulate Ball` in the UI.

## Feature Status

| ID | Feature | Status |
| --- | --- | --- |
| **M1** | Auth & roles (`fan` / `admin` enforced on server) | Done |
| **M2** | Sequenced deliveries, legal-ball overs, run rate, infinite `demo` simulator (2.8 s) | Done |
| **M3** | WebSocket fan-out (< 1 s) & ordered `?since=<seq>` reconnect replay | Done |
| **M4** | Over predictions (`0-5`, `6-10`, `11+`), DB row locking, 10/3/0 scoring, leaderboard | Done |
| **M5** | Realtime fan chat, 5 msgs / 10 s rate limit (`429`), AI moderation (`422`) | Done |
| **M6** | Non-blocking AI ball commentary + grounded Ask the Match with refusal guardrails | Done |
| **M7** | Mobile-first responsive UI, loading/empty/error states, keyboard & ARIA basics | Done |
| **G1** | Scaled WebSocket hub across 2 backend instances with Redis pub/sub & Nginx | Done |
| **G2** | AI innings summary with 3 highlights on innings completion | Done |
| **Bonus** | Browser push notifications for live wickets (`Wicket Alerts` toggle) | Done |

## AI Usage Log

- **Codex** assisted with the initial Express backend scaffolding, Prisma schema setup, simulator, prediction scoring, WebSocket feed, and initial unit tests.
- **Antigravity (Gemini)** assisted with role-based auth fixes, admin `/simulate` & token-scoped `/predictions` wiring, the Next.js light Cricbuzz frontend, the Python FastAPI Gemini AI service (`AI/`), M5 fan chat + moderation, G1 Redis pub/sub + Nginx + Docker Compose, G2 innings summaries, CORS, and documentation updates.
- All code was reviewed, typechecked, linted, and tested (`backend` Jest suites, `frontend` build, `AI` syntax/checks, and live Docker/Vercel/Render verification).

## Verification

```bash
cd backend && npm test          # Jest unit & integration suites (7 suites, 20 tests)
cd backend && npm run build     # TypeScript check & build
cd frontend && npm run lint && npm run build
```

## API & WebSocket Contract

- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` / `POST /api/auth/login` → `{ "token", "user" }`
- `GET /api/matches` · `POST /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` · `GET /api/matches/:id/summaries`
- `WS /ws?matchId=<id>&since=<seq>` — ordered missed-ball replay + live `ball`, `commentary`, `chat`, and `innings_summary` events
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` · `GET /api/matches/:id/predictions`
- `GET /api/matches/:id/leaderboard`
- `GET /api/matches/:id/chat` · `POST /api/matches/:id/chat` `{ text }`
- `POST /api/matches/:id/ask` `{ question }` → `{ "answer" }`
- `POST /api/matches/:id/simulate` (admin only)
