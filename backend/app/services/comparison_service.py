"""Side-by-side comparison of 2–4 of the user's schools (PROJECT_SPEC §11)."""

from uuid import UUID

from supabase import Client

from app.models.comparison import AnnualFigures, ComparedSchool, Comparison, ComparisonInput
from app.models.offers import CostScope, Offer
from app.models.summary import CalculatedAmount, FinancialSummary
from app.services import offer_service
from app.services.calculations import calculate_three_year_totals, calculate_tuition_and_fees
from app.services.school_service import get_school
from app.services.summary_service import DISCLAIMER, currency_for


def _compare_one(db: Client, school_id: UUID) -> ComparedSchool:
    school = get_school(db, school_id)  # 404 if missing or another user's
    offer_row = offer_service.find_offer(db, school_id)
    offer = Offer.model_validate(offer_row) if offer_row else None
    costs = offer_service.read_costs(db, offer_row["id"]) if offer_row else None
    scope = offer.cost_scope if offer else CostScope.ALL
    base = dict(
        school_id=school.id, name=school.name, admission_status=school.admission_status,
        deposit_deadline=school.deposit_deadline, directory=school.directory,
        currency=currency_for(school.country), cost_scope=scope, has_offer=offer is not None,
        has_costs=bool(costs and costs.saved),
    )
    if offer:
        base |= dict(
            scholarship_type=offer.scholarship_type,
            scholarship_conditions=offer.scholarship_conditions,
            minimum_renewal_gpa=offer.minimum_renewal_gpa,
        )
    if not base["has_costs"]:
        return ComparedSchool(**base)
    result = calculate_three_year_totals(costs.years, scope)
    totals = FinancialSummary.build(school.id, base["currency"], scope, result, DISCLAIMER).three_year
    years = [
        AnnualFigures(
            academic_year=y.academic_year,
            tuition_and_fees=CalculatedAmount.from_amount(calculate_tuition_and_fees(y)),
            scholarship=y.scholarship_amount,
        )
        for y in costs.years
    ]
    return ComparedSchool(**base, years=years, three_year=totals)


def _names(schools: list[ComparedSchool]) -> str:
    names = [s.name for s in schools]
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def _rank(schools: list[ComparedSchool]) -> tuple[list[UUID], str | None]:
    """Lowest three-year net cost, only when every school can be fairly compared."""
    no_costs = [s for s in schools if not s.has_costs]
    if no_costs:
        return [], f"No lowest cost is highlighted: {_names(no_costs)} has no costs saved yet."
    incomplete = [s for s in schools if not s.three_year.net_cost.complete]
    if incomplete:
        return [], (
            f"No lowest cost is highlighted: {_names(incomplete)} has blank amounts, so its "
            "net cost is incomplete. Fill them in (enter 0 for anything that's $0) to compare fairly."
        )
    if len({s.currency for s in schools}) > 1:
        return [], (
            "No lowest cost is highlighted: these schools are in different currencies "
            "(U.S. and Canadian dollars), and amounts aren't converted."
        )
    lowest = min(s.three_year.net_cost.value for s in schools)
    return [s.school_id for s in schools if s.three_year.net_cost.value == lowest], None


def compare_schools(db: Client, data: ComparisonInput) -> Comparison:
    schools = [_compare_one(db, school_id) for school_id in data.school_ids]
    lowest, note = _rank(schools)
    return Comparison(
        schools=schools, lowest_net_cost_school_ids=lowest, ranking_note=note, disclaimer=DISCLAIMER
    )
