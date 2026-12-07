"""
Financial offer routes (one offer per school, Years 1–3 of costs).

  GET /api/schools/{school_id}/offer   the offer, or null if none yet
  PUT /api/schools/{school_id}/offer   create or replace the offer
  GET /api/schools/{school_id}/costs   Years 1–3 (amounts null if unknown)
  PUT /api/schools/{school_id}/costs   create or replace all three years
  GET /api/schools/{school_id}/published-costs
                                       the school's published cost of attendance
                                       (for prefilling), or null if none
  GET /api/schools/{school_id}/summary calculated expenses, gift aid, net cost
                                       and funding gap (per year and 3-year)

PUT (rather than POST/PATCH) means "store exactly this": calling it twice
with the same body leaves the same result, which makes saving safe to retry.
Another user's school ID returns 404, the same as an ID that doesn't exist.
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from supabase import Client

from app.models.offers import Costs, CostsInput, Offer, OfferInput, PublishedCosts
from app.models.summary import FinancialSummary
from app.services import offer_service, summary_service
from app.services.supabase_service import get_user_db

router = APIRouter(prefix="/api/schools/{school_id}", tags=["offers"])


@router.get("/offer", response_model=Offer | None)
def get_offer(school_id: UUID, db: Client = Depends(get_user_db)):
    return offer_service.get_offer(db, school_id)


@router.put("/offer", response_model=Offer)
def save_offer(school_id: UUID, data: OfferInput, db: Client = Depends(get_user_db)):
    return offer_service.save_offer(db, school_id, data)


@router.get("/costs", response_model=Costs)
def get_costs(school_id: UUID, db: Client = Depends(get_user_db)):
    return offer_service.get_costs(db, school_id)


@router.put("/costs", response_model=Costs)
def save_costs(school_id: UUID, data: CostsInput, db: Client = Depends(get_user_db)):
    return offer_service.save_costs(db, school_id, data)


@router.get("/published-costs", response_model=PublishedCosts | None)
def get_published_costs(school_id: UUID, db: Client = Depends(get_user_db)):
    return offer_service.get_published_costs(db, school_id)


@router.get("/summary", response_model=FinancialSummary)
def get_summary(school_id: UUID, db: Client = Depends(get_user_db)):
    return summary_service.get_summary(db, school_id)
