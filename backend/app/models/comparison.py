"""Request and response models for POST /api/comparisons."""

from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.directory import DirectoryBadge
from app.models.offers import CostScope, Money, ScholarshipType
from app.models.summary import CalculatedAmount, Totals

MIN_SCHOOLS, MAX_SCHOOLS = 2, 4


class ComparisonInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    school_ids: list[UUID] = Field(min_length=MIN_SCHOOLS, max_length=MAX_SCHOOLS)

    @field_validator("school_ids")
    @classmethod
    def no_duplicates(cls, ids: list[UUID]) -> list[UUID]:
        if len(set(ids)) != len(ids):
            raise ValueError("Choose each school only once.")
        return ids


class AnnualFigures(BaseModel):
    academic_year: int
    tuition_and_fees: CalculatedAmount
    scholarship: Money  # null = not entered


class ComparedSchool(BaseModel):
    school_id: UUID
    name: str
    admission_status: str
    deposit_deadline: date | None
    directory: DirectoryBadge | None = None
    currency: Literal["USD", "CAD"]
    cost_scope: CostScope
    has_offer: bool
    has_costs: bool
    scholarship_type: ScholarshipType | None = None
    scholarship_conditions: str | None = None
    minimum_renewal_gpa: Decimal | None = None
    years: list[AnnualFigures] | None = None
    three_year: Totals | None = None


class Comparison(BaseModel):
    schools: list[ComparedSchool]  # in the order requested
    # The school(s) with the lowest three-year net cost. Empty when ranking would
    # mislead (missing amounts, no costs yet, or mixed USD/CAD); see ranking_note.
    lowest_net_cost_school_ids: list[UUID]
    ranking_note: str | None
    disclaimer: str
