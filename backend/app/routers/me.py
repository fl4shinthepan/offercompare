"""
GET /api/me — the smallest useful protected endpoint.

It proves the whole authentication chain works:
  1. The browser sent a valid Supabase access token.
  2. FastAPI verified it and knows who the user is.
  3. A database query made *as that user* succeeds, and Row Level Security
     only counts that user's schools.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from supabase import Client

from app.security.auth import CurrentUser, get_current_user
from app.services.supabase_service import get_user_db

logger = logging.getLogger("offercompare")
router = APIRouter(prefix="/api", tags=["account"])


class MeResponse(BaseModel):
    id: str
    email: str | None
    school_count: int


@router.get("/me", response_model=MeResponse)
def read_me(
    user: CurrentUser = Depends(get_current_user),
    db: Client = Depends(get_user_db),
) -> MeResponse:
    try:
        # head=True + count="exact" asks only for the number of rows.
        result = db.table("schools").select("id", count="exact", head=True).execute()
    except Exception:
        logger.exception("Database check failed for /api/me")
        raise HTTPException(status_code=502, detail="Could not reach the database.")

    return MeResponse(id=user.id, email=user.email, school_count=result.count or 0)
