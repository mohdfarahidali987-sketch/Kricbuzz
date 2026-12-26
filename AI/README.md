# Krikbuzz Live — Python AI Service (Gemini)

FastAPI service that connects directly to PostgreSQL and Google Gemini to provide:
- `POST /commentary` — Generates one short line of commentary strictly from a stored ball row and saves it to `"Ball"."commentary"`.
- `POST /ask` — Computes exact statistics from stored `"Match"` and `"Ball"` rows and answers fan questions strictly from that data (refusing anything unavailable).
- `GET /health` — Reports service, database, and Gemini configuration status.

## Setup

```bash
cd AI
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `AI/.env` and set your real `GEMINI_API_KEY` (get one from https://aistudio.google.com/apikey).
`DATABASE_URL` is automatically reused from `db/.env` if you leave it unset in `AI/.env`.

## Run

```bash
source .venv/bin/activate
uvicorn main:app --reload --port 8000
```

## Notes
- The Node.js backend calls this service at `AI_SERVICE_URL` (default `http://localhost:8000`).
- Commentary is generated asynchronously **after** each ball commits so it never blocks the live WebSocket feed.
- If `GEMINI_API_KEY` is missing or Gemini temporarily fails, safe data-only fallbacks ensure the live feed and `/ask` route keep working without hallucinating.
