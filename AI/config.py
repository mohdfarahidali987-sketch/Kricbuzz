from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
import os
from dotenv import load_dotenv

AI_DIR = Path(__file__).resolve().parent
ROOT_DIR = AI_DIR.parent

# Load AI/.env first, then fall back to db/.env for DATABASE_URL without overriding AI/.env
load_dotenv(AI_DIR / ".env", override=False)
load_dotenv(ROOT_DIR / "db" / ".env", override=False)

PRISMA_ONLY_PARAMS = {"schema", "pgbouncer", "connection_limit", "pool_timeout"}


def normalize_database_url(raw_url: str) -> str:
    """Strip Prisma-only query parameters so psycopg can connect cleanly."""
    if not raw_url:
        return ""
    parts = urlsplit(raw_url)
    filtered = [
        (k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if k not in PRISMA_ONLY_PARAMS
    ]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(filtered), parts.fragment))


GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
DATABASE_URL: str = normalize_database_url(os.getenv("DATABASE_URL", "").strip())
AI_PORT: int = int(os.getenv("AI_PORT", "8000"))
