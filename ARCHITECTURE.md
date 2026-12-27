# Architecture

Krikbuzz Live is split into four focused services backed by PostgreSQL and Redis:

```text
Browser (:3001)
   │
   ├── HTTP (/api/*) ──► Next.js (:3001) ──► Nginx (:3000) ──► backend-1 / backend-2 (:3000)
   │                                                                   │
   └── WS (/ws) ──────────────────────────► Nginx (:3000) ─────────────┤
                                                                       ├──► Redis (:6379) [Pub/Sub + Rate Limit]
                                                                       ├──► PostgreSQL (:5432)
                                                                       └──► Python AI (:8000) ──► Gemini + Postgres
```

## Services & Responsibilities

1. **Frontend (`frontend/`, Next.js Pages Router)**
   - Mobile-first light UI with sticky scoreboard, over-grouped ball feed, prediction card, live leaderboard, fan chat, Ask the Match, AI innings summaries, and browser wicket notifications.
   - Reconnects WebSocket automatically using the last seen `seq` (`?since=<seq>`) so no balls are missed.

2. **Backend API & Realtime Hub (`backend/`, Node + Express + `ws`)**
   - **Auth & Roles:** `bcryptjs` password hashing and `jsonwebtoken` (`sub`, `role`), with `requireAdmin` verified against PostgreSQL.
   - **Simulator & Live Feed:** `simulator.service.ts` locks the `Match` row (`FOR NO KEY UPDATE`) and coordinates ticks via `clock_timestamp()` every ~2.8 s for `demo`, computing legal overs, wides, run rate, and infinite innings rollover.
   - **Ordered Replay + Live Fan-out:** `ball-feed.ts` replays missed deliveries from PostgreSQL in `seq` order before switching a subscriber to live broadcasts, preventing out-of-order frames or slow-client blocking.
   - **Predictions & Scoring:** `over.service.ts` uses `SELECT ... FOR UPDATE` on `MatchOver` (`OPEN` → `IN_PROGRESS` → `COMPLETE` / `CANCELLED`) to prevent late/double predictions and atomically award `10` / `3` / `0` points.
   - **Multi-Instance Scaling:** `redis-pubsub.ts` fans out `ball`, `commentary`, `chat`, and `innings_summary` events across instances; `chat-rate-limiter.ts` enforces 5 messages / 10 s globally using Redis sorted sets (with in-memory fallback for local/single-instance runs).

3. **Python AI Service (`AI/`, FastAPI + `google-genai`)**
   - Reads `Match` and `Ball` rows directly from PostgreSQL and computes exact verifiable statistics before prompting Gemini.
   - **Non-blocking Commentary:** Triggered asynchronously after ball commit (`POST /commentary`), persisted to `"Ball"."commentary"`, and pushed over WebSocket.
   - **Grounded Q&A (`POST /ask`):** Answers strictly from computed DB stats and refuses questions whose data isn't stored (e.g. individual player names).
   - **Chat Moderation (`POST /moderate`):** Fast profanity filter + Gemini check returning `allowed: false` (HTTP `422` from backend) for abuse while allowing normal cricket banter.
   - **Innings Summary (`POST /innings-summary`):** Triggered on `inningsEnded`, persists a summary + 3 highlights to `"InningsSummary"`, and broadcasts live.

4. **Database (`db/`, PostgreSQL + Prisma)**
   - Models: `User` (`role`), `Match`, `Ball` (`@@unique([matchId, seq])`), `MatchOver`, `Prediction` (`@@unique([matchId, userId, innings, over])`), `ChatMessage`, `InningsSummary`.
