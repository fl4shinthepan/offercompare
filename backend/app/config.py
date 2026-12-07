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


def _allowed_origins(value: str) -> list[str]:
    """CORS origins from a comma-separated list. A wildcard "*" is always
    dropped, so a misconfigured environment can't open the API to every site."""
    return [origin for origin in _split_csv(value) if origin != "*"]


def _clean_supabase_url(value: str | None) -> str | None:
    """Accept the project URL even if someone pasted the /rest/v1 endpoint."""
    if not value:
        return None
    url = value.strip().rstrip("/")
    if url.endswith("/rest/v1"):
        url = url[: -len("/rest/v1")]
    return url


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_version: str
    environment: str
    # Browser origins allowed to call this API (CORS). "*" is never accepted.
    allowed_origins: list[str]
    # Public Supabase values. The publishable key is safe to expose:
    # Row Level Security still restricts what it can do.
    supabase_url: str | None
    supabase_publishable_key: str | None

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_publishable_key)

    @property
    def supabase_issuer(self) -> str:
        """The `iss` claim Supabase puts in every access token."""
        return f"{self.supabase_url}/auth/v1"

    @property
    def supabase_jwks_url(self) -> str:
        """Where Supabase publishes its public token-signing keys."""
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings(
        app_name="OfferCompare API",
        app_version="0.2.0",
        environment=os.getenv("APP_ENV", "development"),
        allowed_origins=_allowed_origins(os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")),
        supabase_url=_clean_supabase_url(os.getenv("SUPABASE_URL")),
        supabase_publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY") or None,
    )
