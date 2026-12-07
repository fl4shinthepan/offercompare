"""Request and response models for POST /api/scenarios/calculate."""

from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, field_serializer, model_validator

from app.models.offers import CostScope, Money
from app.models.summary import CalculatedAmount, Totals, YearSummary
from app.services.scenarios import Scenario


class ScenarioInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    school_id: UUID
    scenario: Scenario
    custom_year_2_scholarship: Money = None
    custom_year_3_scholarship: Money = None

    @model_validator(mode="after")
    def custom_needs_amounts(self):
        if self.scenario == Scenario.CUSTOM:
            if self.custom_year_2_scholarship is None or self.custom_year_3_scholarship is None:
                raise ValueError("Enter both the Year 2 and Year 3 scholarship (0 if none).")
        elif self.custom_year_2_scholarship is not None or self.custom_year_3_scholarship is not None:
            raise ValueError("Custom amounts are only used with the custom scenario.")
        return self


class ScenarioYear(BaseModel):
    academic_year: int
    original_scholarship: Money
    revised_scholarship: Money
    original: YearSummary
    revised: YearSummary


class ScenarioResult(BaseModel):
    school_id: UUID
    school_name: str
    currency: str
    cost_scope: CostScope
    scenario: Scenario
    label: str
    years: list[ScenarioYear]
    original: Totals
    revised: Totals
    # revised − original three-year net cost (negative = cheaper). Complete only
    # when both net costs are complete.
    net_cost_difference: CalculatedAmount
    # One decimal place, e.g. 20.0 for +20%; null when not meaningful.
    net_cost_percent_change: Decimal | None
    hypothetical_note: str
    disclaimer: str

    @field_serializer("net_cost_percent_change")
    def percent_string(self, value: Decimal | None) -> str | None:
        return None if value is None else f"{value:.1f}"
