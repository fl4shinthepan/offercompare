"""Calculated financial summary for one school, and the dashboard's lowest net cost."""

from decimal import Decimal
from uuid import UUID

from supabase import Client

from app.models.offers import COST_FIELDS, CostScope, YearCosts
from app.models.summary import FinancialSummary
from app.services import offer_service
from app.services.calculations import calculate_three_year_totals
from app.services.db_errors import database_errors
from app.services.school_service import get_school

DISCLAIMER = (
    "Estimates only, calculated from the amounts you entered. They don't include "
    "loan interest, repayment or future tuition increases, and aren't a guarantee "
    "of what you will pay."
)


def currency_for(country: str | None) -> str:
    return "CAD" if country == "CA" else "USD"


def get_summary(db: Client, school_id: UUID) -> FinancialSummary:
    school = get_school(db, school_id)  # 404 if missing or not the user's
    currency = currency_for(school.country)
    offer = offer_service.get_offer(db, school_id)
    scope = offer.cost_scope if offer else CostScope.ALL
    costs = offer_service.get_costs(db, school_id)
    if not offer or not costs.saved:
        return FinancialSummary.build(school_id, currency, scope, None, DISCLAIMER)
    result = calculate_three_year_totals(costs.years, scope)
    return FinancialSummary.build(school_id, currency, scope, result, DISCLAIMER)


def lowest_three_year_net_cost(db: Client, schools: list[dict]) -> tuple[Decimal, dict] | None:
    """
    The lowest complete three-year net cost among the user's U.S. (USD) schools.

    Schools with any missing input are skipped, so an incomplete entry can't look
    cheapest. Canadian schools (CAD) aren't mixed with USD amounts.
    Returns (amount, school row) or None.
    """
    by_id = {s["id"]: s for s in schools if currency_for(s.get("country")) == "USD"}
    if not by_id:
        return None
    with database_errors():
        offers = db.table("offers").select("id, school_id, cost_scope").execute().data
        rows = (
            db.table("annual_costs")
            .select("offer_id, academic_year, " + ", ".join(COST_FIELDS))
            .execute()
            .data
        )
    years_by_offer: dict[str, list[YearCosts]] = {}
    for row in rows:
        year = YearCosts.model_validate({k: row.get(k) for k in ("academic_year", *COST_FIELDS)})
        years_by_offer.setdefault(row["offer_id"], []).append(year)

    best: tuple[Decimal, dict] | None = None
    for offer in offers:
        school = by_id.get(offer.get("school_id"))
        years = years_by_offer.get(offer["id"], [])
        if not school or len(years) != 3:
            continue
        net = calculate_three_year_totals(years, offer.get("cost_scope") or CostScope.ALL).net_cost
        if net.complete and (best is None or net.value < best[0]):
            best = (net.value, school)
    return best
