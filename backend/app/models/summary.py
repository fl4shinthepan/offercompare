"""
Response models for GET /api/schools/{id}/summary (calculated figures).

Money is sent as a string with two decimals ("150000.00"). Every figure has
`complete` and `missing`: when an input was left blank, the figure is the sum
of what was entered and `missing` lists the blanks (never silently $0).
"""

from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, field_serializer

from app.models.offers import CostScope
from app.services.calculations import Amount, ThreeYearResult


class MissingValueOut(BaseModel):
    academic_year: int
    field: str


class CalculatedAmount(BaseModel):
    value: Decimal
    complete: bool
    missing: list[MissingValueOut]

    @field_serializer("value")
    def money_string(self, value: Decimal) -> str:
        return f"{value:.2f}"

    @classmethod
    def from_amount(cls, amount: Amount) -> "CalculatedAmount":
        return cls(
            value=amount.value,
            complete=amount.complete,
            missing=[MissingValueOut(academic_year=m.academic_year, field=m.field) for m in amount.missing],
        )


class YearSummary(BaseModel):
    academic_year: int
    expenses: CalculatedAmount
    gift_aid: CalculatedAmount
    net_cost: CalculatedAmount
    funding_gap: CalculatedAmount


class Totals(BaseModel):
    expenses: CalculatedAmount
    gift_aid: CalculatedAmount
    net_cost: CalculatedAmount
    funding_gap: CalculatedAmount


class FinancialSummary(BaseModel):
    school_id: UUID
    currency: Literal["USD", "CAD"]
    cost_scope: CostScope
    # False until an offer and its Year 1–3 costs have been saved; then years/totals are null.
    has_costs: bool
    years: list[YearSummary] | None = None
    three_year: Totals | None = None
    disclaimer: str

    @classmethod
    def build(cls, school_id, currency, scope, result: ThreeYearResult | None, disclaimer: str):
        if result is None:
            return cls(school_id=school_id, currency=currency, cost_scope=scope,
                       has_costs=False, disclaimer=disclaimer)
        amt = CalculatedAmount.from_amount
        return cls(
            school_id=school_id, currency=currency, cost_scope=scope, has_costs=True,
            years=[
                YearSummary(academic_year=y.academic_year, expenses=amt(y.expenses),
                            gift_aid=amt(y.gift_aid), net_cost=amt(y.net_cost),
                            funding_gap=amt(y.funding_gap))
                for y in result.years
            ],
            three_year=Totals(expenses=amt(result.expenses), gift_aid=amt(result.gift_aid),
                              net_cost=amt(result.net_cost), funding_gap=amt(result.funding_gap)),
            disclaimer=disclaimer,
        )
