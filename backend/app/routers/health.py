"""
Health-check routes.

A "route" connects an HTTP method + URL path to a Python function.
When the browser sends GET /api/health, FastAPI calls `health()` and
converts the returned Pydantic model to JSON.
"""

from fastapi import APIRouter
from pydantic import BaseModel

from app.config import get_settings

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    """Shape of the JSON returned by the health endpoint."""

    status: str
    service: str
    version: str


def _health() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(status="ok", service=settings.app_name, version=settings.app_version)


@router.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Used by the Next.js frontend to confirm the API is reachable."""
    return _health()


@router.get("/health", response_model=HealthResponse, include_in_schema=False)
def health_root() -> HealthResponse:
    """Same check at /health, as listed in the project spec."""
    return _health()
