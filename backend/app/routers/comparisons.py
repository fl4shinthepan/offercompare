"""
POST /api/comparisons   compare 2–4 of the user's schools side by side.

The body lists school IDs; the backend loads each one under the user's own
token (RLS), so another user's ID returns 404, never their data.
"""

from fastapi import APIRouter, Depends
from supabase import Client

from app.models.comparison import Comparison, ComparisonInput
from app.services import comparison_service
from app.services.supabase_service import get_user_db

router = APIRouter(prefix="/api/comparisons", tags=["comparisons"])


@router.post("", response_model=Comparison)
def compare(data: ComparisonInput, db: Client = Depends(get_user_db)):
    return comparison_service.compare_schools(db, data)
