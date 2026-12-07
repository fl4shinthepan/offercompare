"""
POST /api/scenarios/calculate   run a scholarship scenario on a saved offer.

Read-only: the saved offer and costs are never modified. 409 if the school
has no saved costs yet; 404 if the school isn't the user's.
"""

from fastapi import APIRouter, Depends
from supabase import Client

from app.models.scenarios import ScenarioInput, ScenarioResult
from app.services import scenario_service
from app.services.supabase_service import get_user_db

router = APIRouter(prefix="/api/scenarios", tags=["scenarios"])


@router.post("/calculate", response_model=ScenarioResult)
def calculate(data: ScenarioInput, db: Client = Depends(get_user_db)):
    return scenario_service.calculate_scenario(db, data)
