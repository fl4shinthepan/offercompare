"""
Financial calculations for one school's offer (PROJECT_SPEC §9).

Per year:
    Total expenses = the counted expense lines (all seven by default; see cost_scope)
    Gift aid       = scholarship + additional grants
    Net cost       = max(0, total expenses − gift aid)
    Funding gap    = max(0, net cost − personal contribution)
Three-year totals = the sum of each figure across Years 1–3.

Pure functions: no database, no web framework. Money is `Decimal`, never float.

Missing values are never silently treated as $0. A blank (None) amount is
left out of the sum AND recorded in `missing`, so every result says whether
it is complete. A result with missing inputs is "incomplete": the value is the
sum of what was entered, and the UI must say so. A confirmed 0 is not missing.

Lines excluded by cost_scope (e.g. living costs for a student living with
family) are not counted and are not reported as missing.
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any

from app.models.offers import CostScope, counted_expenses

ZERO = Decimal("0.00")
GIFT_AID_FIELDS = ("scholarship_amount", "additional_grants")


@dataclass(frozen=True)
class MissingValue:
    academic_year: int
    field: str


@dataclass(frozen=True)
class Amount:
    """A calculated figure plus the blank inputs it could not include."""

    value: Decimal
    missing: tuple[MissingValue, ...] = field(default_factory=tuple)

    @property
    def complete(self) -> bool:
        return not self.missing


@dataclass(frozen=True)
class YearResult:
    academic_year: int
    expenses: Amount
    gift_aid: Amount
    net_cost: Amount
    funding_gap: Amount


@dataclass(frozen=True)
class ThreeYearResult:
    years: tuple[YearResult, ...]
    expenses: Amount
    gift_aid: Amount
    net_cost: Amount
    funding_gap: Amount


# ------------------------------------------------------------------ helpers

def _check_amount(value: Any, name: str) -> Decimal | None:
    """Accept None (unknown), Decimal or int. Reject floats, negatives and NaN."""
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, Decimal | int):
        # Floats can't hold most cents exactly, so they are refused outright.
        raise ValueError(f"{name} must be a Decimal amount, not {type(value).__name__}.")
    number = Decimal(value)
    if not number.is_finite():
        raise ValueError(f"{name} must be a finite amount.")
    if number < 0:
        raise ValueError(f"{name} can't be negative.")
    return number


def _read(year: Any, name: str) -> Decimal | None:
    raw = year.get(name) if isinstance(year, Mapping) else getattr(year, name, None)
    return _check_amount(raw, name)


def _year_number(year: Any) -> int:
    number = year.get("academic_year") if isinstance(year, Mapping) else year.academic_year
    if number not in (1, 2, 3):
        raise ValueError("academic_year must be 1, 2 or 3.")
    return number


def _sum_fields(year: Any, fields: Iterable[str]) -> Amount:
    number = _year_number(year)
    total, missing = ZERO, []
    for name in fields:
        value = _read(year, name)
        if value is None:
            missing.append(MissingValue(number, name))
        else:
            total += value
    return Amount(total, tuple(missing))


def _sum_amounts(amounts: Iterable[Amount]) -> Amount:
    amounts = list(amounts)
    return Amount(
        sum((a.value for a in amounts), ZERO),
        tuple(m for a in amounts for m in a.missing),
    )


# ------------------------------------------------------------ public API

def calculate_annual_expenses(year: Any, scope: CostScope = CostScope.ALL) -> Amount:
    """Total expenses for one year: only the lines counted under `scope`."""
    return _sum_fields(year, counted_expenses(CostScope(scope)))


def calculate_tuition_and_fees(year: Any) -> Amount:
    """Tuition + mandatory fees for one year, as entered (for display; ignores cost_scope)."""
    return _sum_fields(year, ("tuition", "mandatory_fees"))


def calculate_gift_aid(year: Any) -> Amount:
    """Scholarship + additional grants for one year."""
    return _sum_fields(year, GIFT_AID_FIELDS)


def calculate_annual_net_cost(expenses: Amount, gift_aid: Amount) -> Amount:
    """max(0, expenses − gift aid). Missing inputs of both are carried forward."""
    return Amount(max(ZERO, expenses.value - gift_aid.value), expenses.missing + gift_aid.missing)


def calculate_annual_funding_gap(net_cost: Amount, year: Any) -> Amount:
    """max(0, net cost − personal contribution)."""
    contribution = _sum_fields(year, ("personal_contribution",))
    return Amount(
        max(ZERO, net_cost.value - contribution.value),
        net_cost.missing + contribution.missing,
    )


def calculate_year(year: Any, scope: CostScope = CostScope.ALL) -> YearResult:
    expenses = calculate_annual_expenses(year, scope)
    gift_aid = calculate_gift_aid(year)
    net_cost = calculate_annual_net_cost(expenses, gift_aid)
    return YearResult(
        academic_year=_year_number(year),
        expenses=expenses,
        gift_aid=gift_aid,
        net_cost=net_cost,
        funding_gap=calculate_annual_funding_gap(net_cost, year),
    )


def calculate_three_year_totals(years: Iterable[Any], scope: CostScope = CostScope.ALL) -> ThreeYearResult:
    """Each figure for Years 1–3 and its three-year sum. Exactly one entry per year is required."""
    results = sorted((calculate_year(y, scope) for y in years), key=lambda r: r.academic_year)
    if [r.academic_year for r in results] != [1, 2, 3]:
        raise ValueError("Provide exactly one entry each for Years 1, 2 and 3.")
    return ThreeYearResult(
        years=tuple(results),
        expenses=_sum_amounts(r.expenses for r in results),
        gift_aid=_sum_amounts(r.gift_aid for r in results),
        # Sum of each year's net cost (spec §9), so a big Year 1 scholarship
        # can't make Years 2–3 look cheaper than they are.
        net_cost=_sum_amounts(r.net_cost for r in results),
        funding_gap=_sum_amounts(r.funding_gap for r in results),
    )
