"""
Application settings, read from environment variables.

Environment variables keep configuration (and, later, secrets) out of the
source code. Locally they come from backend/.env; on Vercel they are set
in the project's Environment Variables settings.
"""

import os
from dataclasses import dataclass
from functools import lru_cache

from dotenv import load_dotenv

# Load backend/.env if it exists (local development only; never committed).
load_dotenv()


def _split_csv(value: str) -> list[str]:
    """Turn "a, b,c" into ["a", "b", "c"], dropping blanks."""
    return [item.strip().rstrip("/") for item in value.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_version: str
    environment: str
    # Browser origins allowed to call this API (CORS). Never "*" in production.
    allowed_origins: list[str]
    # Supabase values are added in Phase 2; they are optional for now.
    supabase_url: str | None
    supabase_publishable_key: str | None


@lru_cache
def get_settings() -> Settings:
    return Settings(
        app_name="OfferCompare API",
        app_version="0.1.0",
        environment=os.getenv("APP_ENV", "development"),
        allowed_origins=_split_csv(os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")),
        supabase_url=os.getenv("SUPABASE_URL") or None,
        supabase_publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY") or None,
    )
