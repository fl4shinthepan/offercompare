"""
Scholarship scenarios (PROJECT_SPEC §10): "what if" versions of a saved offer.

  A  original           the amounts as saved, all three years
  B  lost_after_year_1  Year 1 unchanged; Years 2–3 scholarship = $0
  C  reduced_50         Year 1 unchanged; Years 2–3 scholarship halved
  D  custom             Year 1 unchanged; user-entered Year 2 and Year 3 scholarship

Only the scholarship changes. Grants, expenses and contributions stay as saved.
Pure functions on copies: the saved offer is never modified.
"""

from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal
from enum import StrEnum

from app.models.offers import CostScope, YearCosts
from app.services.calculations import Amount, ThreeYearResult, calculate_three_year_totals

CENTS = Decimal("0.01")


class Scenario(StrEnum):
    ORIGINAL = "original"
    LOST_AFTER_YEAR_1 = "lost_after_year_1"
    REDUCED_50 = "reduced_50"
    CUSTOM = "custom"


SCENARIO_LABELS = {
    Scenario.ORIGINAL: "A — Original offer",
    Scenario.LOST_AFTER_YEAR_1: "B — Scholarship lost after Year 1",
    Scenario.REDUCED_50: "C — Scholarship cut 50% after Year 1",
    Scenario.CUSTOM: "D — Custom Year 2 and Year 3 scholarship",
}


def _halve(value: Decimal | None) -> Decimal | None:
    # A blank scholarship stays blank (unknown); half of a known amount is rounded to cents.
    return None if value is None else (value / 2).quantize(CENTS, rounding=ROUND_HALF_UP)


def apply_scenario(
    years: Sequence[YearCosts],
    scenario: Scenario,
    custom_year_2: Decimal | None = None,
    custom_year_3: Decimal | None = None,
) -> list[YearCosts]:
    """Return revised copies of Years 1–3. The inputs are not changed."""
    scenario = Scenario(scenario)
    if scenario == Scenario.CUSTOM and (custom_year_2 is None or custom_year_3 is None):
        raise ValueError("Enter both the Year 2 and Year 3 scholarship for a custom scenario.")
    revised = []
    for year in sorted(years, key=lambda y: y.academic_year):
        amount = year.scholarship_amount
        if year.academic_year > 1:
            if scenario == Scenario.LOST_AFTER_YEAR_1:
                amount = Decimal("0.00")
            elif scenario == Scenario.REDUCED_50:
                amount = _halve(amount)
            elif scenario == Scenario.CUSTOM:
                amount = custom_year_2 if year.academic_year == 2 else custom_year_3
        revised.append(year.model_copy(update={"scholarship_amount": amount}))
    return revised


def percent_change(original: Amount, revised: Amount) -> Decimal | None:
    """
    (revised − original) / original × 100, to one decimal place.
    None when it wouldn't mean anything: the original is $0, or either figure is incomplete.
    """
    if not (original.complete and revised.complete) or original.value == 0:
        return None
    return ((revised.value - original.value) / original.value * 100).quantize(
        Decimal("0.1"), rounding=ROUND_HALF_UP
    )


def run_scenario(
    years: Sequence[YearCosts],
    scope: CostScope,
    scenario: Scenario,
    custom_year_2: Decimal | None = None,
    custom_year_3: Decimal | None = None,
) -> tuple[ThreeYearResult, ThreeYearResult, list[YearCosts]]:
    """(original results, revised results, revised inputs)."""
    revised_years = apply_scenario(years, scenario, custom_year_2, custom_year_3)
    return (
        calculate_three_year_totals(years, scope),
        calculate_three_year_totals(revised_years, scope),
        revised_years,
    )
