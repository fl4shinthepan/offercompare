"""
Database operations for a school's offer and its Year 1–3 costs.

As in school_service.py, `db` acts AS the signed-in user, so Row Level
Security limits every query to their own rows. We still look the school up
first: that turns "not yours / doesn't exist" into a clear 404 instead of a
foreign-key error, and the composite foreign keys in the database are a
second line of defence.

"Upsert" = insert the row if it doesn't exist yet, otherwise update it.
The unique constraints (one offer per school; one row per offer and year)
tell Postgres which existing row to update.
"""

from uuid import UUID

from fastapi import HTTPException
from supabase import Client

from app.models.offers import COST_FIELDS, Costs, CostsInput, Offer, OfferInput, YearCosts
from app.services.db_errors import database_errors
from app.services.school_service import get_school

OFFER_COLUMNS = (
    "id, school_id, scholarship_type, scholarship_conditions, minimum_renewal_gpa, "
    "scholarship_duration_years, deposit_amount, notes, created_at, updated_at"
)
COST_COLUMNS = "academic_year, " + ", ".join(COST_FIELDS) + ", updated_at"


def _find_offer(db: Client, school_id: UUID) -> dict | None:
    with database_errors():
        rows = (
            db.table("offers").select(OFFER_COLUMNS).eq("school_id", str(school_id)).execute().data
        )
    return rows[0] if rows else None


def get_offer(db: Client, school_id: UUID) -> Offer | None:
    """The school's offer, or None if no offer has been entered yet."""
    get_school(db, school_id)  # 404 if the school isn't the user's
    row = _find_offer(db, school_id)
    return Offer.model_validate(row) if row else None


def save_offer(db: Client, school_id: UUID, data: OfferInput) -> Offer:
    get_school(db, school_id)
    payload = {"school_id": str(school_id), **data.model_dump(mode="json")}
    with database_errors():
        db.table("offers").upsert(payload, on_conflict="school_id").execute()
    return Offer.model_validate(_find_offer(db, school_id))


def _empty_year(year: int) -> YearCosts:
    return YearCosts(academic_year=year)


def _read_costs(db: Client, offer_id: str) -> Costs:
    with database_errors():
        rows = (
            db.table("annual_costs")
            .select(COST_COLUMNS)
            .eq("offer_id", offer_id)
            .order("academic_year")
            .execute()
            .data
        )
    by_year = {row["academic_year"]: row for row in rows}
    years = [
        YearCosts.model_validate({k: by_year[y][k] for k in ("academic_year", *COST_FIELDS)})
        if y in by_year
        else _empty_year(y)
        for y in (1, 2, 3)
    ]
    updated = max((row["updated_at"] for row in rows), default=None)
    return Costs(saved=bool(rows), years=years, updated_at=updated)


def get_costs(db: Client, school_id: UUID) -> Costs:
    get_school(db, school_id)
    offer = _find_offer(db, school_id)
    if not offer:
        return Costs(saved=False, years=[_empty_year(y) for y in (1, 2, 3)])
    return _read_costs(db, offer["id"])


def save_costs(db: Client, school_id: UUID, data: CostsInput) -> Costs:
    get_school(db, school_id)
    offer = _find_offer(db, school_id)
    if not offer:
        # Costs belong to an offer (annual_costs.offer_id), so it must exist first.
        raise HTTPException(status_code=409, detail="Save the scholarship details first.")
    rows = [{"offer_id": offer["id"], **year.model_dump(mode="json")} for year in data.years]
    with database_errors():
        # One request = one SQL statement, so all three years save together or not at all.
        db.table("annual_costs").upsert(rows, on_conflict="offer_id,academic_year").execute()
    return _read_costs(db, offer["id"])
