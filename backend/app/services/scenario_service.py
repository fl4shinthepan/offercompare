"""Loads a saved offer and runs a scholarship scenario on a copy of it."""

from fastapi import HTTPException
from supabase import Client

from app.models.offers import CostScope, Offer
from app.models.scenarios import ScenarioInput, ScenarioResult, ScenarioYear
from app.models.summary import CalculatedAmount, FinancialSummary
from app.services import offer_service
from app.services.calculations import Amount
from app.services.scenarios import SCENARIO_LABELS, percent_change, run_scenario
from app.services.school_service import get_school
from app.services.summary_service import DISCLAIMER, currency_for

HYPOTHETICAL = (
    "Hypothetical scenario, not a prediction. Your saved offer is not changed; "
    "only the scholarship for Years 2 and 3 is adjusted here."
)


def calculate_scenario(db: Client, data: ScenarioInput) -> ScenarioResult:
    school = get_school(db, data.school_id)  # 404 if missing or another user's
    offer_row = offer_service.find_offer(db, data.school_id)
    costs = offer_service.read_costs(db, offer_row["id"]) if offer_row else None
    if not costs or not costs.saved:
        raise HTTPException(status_code=409, detail="Save this school's costs before trying scenarios.")
    scope = Offer.model_validate(offer_row).cost_scope or CostScope.ALL
    currency = currency_for(school.country)

    original, revised, revised_years = run_scenario(
        costs.years, scope, data.scenario, data.custom_year_2_scholarship, data.custom_year_3_scholarship
    )
    original_summary, revised_summary = (
        FinancialSummary.build(school.id, currency, scope, result, DISCLAIMER)
        for result in (original, revised)
    )
    difference = Amount(
        revised.net_cost.value - original.net_cost.value,
        original.net_cost.missing + revised.net_cost.missing,
    )
    return ScenarioResult(
        school_id=school.id,
        school_name=school.name,
        currency=currency,
        cost_scope=scope,
        scenario=data.scenario,
        label=SCENARIO_LABELS[data.scenario],
        years=[
            ScenarioYear(
                academic_year=before.academic_year,
                original_scholarship=before.scholarship_amount,
                revised_scholarship=after.scholarship_amount,
                original=o,
                revised=r,
            )
            for before, after, o, r in zip(
                costs.years, revised_years, original_summary.years, revised_summary.years, strict=True
            )
        ],
        original=original_summary.three_year,
        revised=revised_summary.three_year,
        net_cost_difference=CalculatedAmount.from_amount(difference),
        net_cost_percent_change=percent_change(original.net_cost, revised.net_cost),
        hypothetical_note=HYPOTHETICAL,
        disclaimer=DISCLAIMER,
    )
