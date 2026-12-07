"""
Pydantic schemas for a school's financial offer and its Year 1–3 costs.

Money is handled with Python's `Decimal` type, never `float`. Floats store
numbers in binary and can't represent most cents exactly (0.1 + 0.2 is
0.30000000000000004), which is unacceptable for money. Decimal stores
"60000.50" exactly, and the database column is NUMERIC(12,2) to match.

Blank vs zero matters:
  * a blank field becomes None (null) = "unknown / not entered yet"
  * "0" becomes Decimal("0.00")      = "confirmed $0"
The calculations in Phase 5 treat these differently, so we never turn a
blank into 0.
"""

from datetime import datetime
from decimal import Decimal, InvalidOperation
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator

CENTS = Decimal("0.01")
# NUMERIC(12,2): up to 10 digits before the decimal point.
MAX_MONEY = Decimal("9999999999.99")
MAX_GPA = Decimal("4.33")


class ScholarshipType(StrEnum):
    GUARANTEED = "Guaranteed"
    CONDITIONAL = "Conditional"
    OTHER_OR_UNKNOWN = "Other or Unknown"


def _to_decimal(value, *, what: str) -> Decimal | None:
    """Turn user input ("60,000", "$1,200.50", 75000, "") into a Decimal or None."""
    if value is None:
        return None
    if isinstance(value, bool):  # True/False are ints in Python; reject them.
        raise ValueError(f"Enter {what}.")
    if isinstance(value, str):
        value = value.strip().replace(",", "").removeprefix("$").strip()
        if value == "":
            return None
    try:
        # str() first so a float like 0.1 becomes exactly Decimal("0.1").
        number = Decimal(str(value))
    except InvalidOperation:
        raise ValueError(f"Enter {what}.") from None
    if not number.is_finite():
        raise ValueError(f"Enter {what}.")
    return number


def parse_money(value) -> Decimal | None:
    number = _to_decimal(value, what="a dollar amount, like 60000 or 60000.50")
    if number is None:
        return None
    if number < 0:
        raise ValueError("Amounts can't be negative.")
    if number != number.quantize(CENTS):
        raise ValueError("Use at most 2 decimal places (cents).")
    if number > MAX_MONEY:
        raise ValueError("That amount is too large.")
    return number.quantize(CENTS)


def parse_gpa(value) -> Decimal | None:
    number = _to_decimal(value, what="a GPA, like 3.00")
    if number is None:
        return None
    if not Decimal(0) <= number <= MAX_GPA:
        raise ValueError("GPA must be between 0.00 and 4.33.")
    if number != number.quantize(CENTS):
        raise ValueError("Use at most 2 decimal places.")
    return number.quantize(CENTS)


# "Annotated" attaches the parser to the type, so every money field reuses it.
Money = Annotated[Decimal | None, BeforeValidator(parse_money)]
Gpa = Annotated[Decimal | None, BeforeValidator(parse_gpa)]


def _blank_to_none(value):
    if isinstance(value, str):
        return value.strip() or None
    return value


# ------------------------------------------------------------------ offer

class CostScope(StrEnum):
    """Which expense lines count toward totals. Excluded amounts are kept, just not counted."""

    ALL = "all"
    TUITION_ONLY = "tuition_only"  # tuition + mandatory fees only (e.g. living with family)
    LIVING_ONLY = "living_only"  # living costs only (e.g. tuition paid by someone else)


TUITION_AND_FEES = ("tuition", "mandatory_fees")
LIVING_COSTS = ("housing", "food", "transportation", "health_insurance", "other_expenses")


def counted_expenses(scope: "CostScope") -> tuple[str, ...]:
    """The expense fields that count toward totals for this scope (used by Phase 5)."""
    if scope == CostScope.TUITION_ONLY:
        return TUITION_AND_FEES
    if scope == CostScope.LIVING_ONLY:
        return LIVING_COSTS
    return TUITION_AND_FEES + LIVING_COSTS


class OfferInput(BaseModel):
    """
    Body for PUT /api/schools/{id}/offer. PUT replaces the whole offer:
    any field left out is saved as blank (or the default type).
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    scholarship_type: ScholarshipType = ScholarshipType.OTHER_OR_UNKNOWN
    scholarship_conditions: str | None = Field(default=None, max_length=2000)
    minimum_renewal_gpa: Gpa = None
    scholarship_duration_years: int | None = Field(default=None, ge=1, le=3, strict=True)
    deposit_amount: Money = None
    notes: str | None = Field(default=None, max_length=5000)
    cost_scope: CostScope = CostScope.ALL

    _blank_strings = field_validator("scholarship_conditions", "notes", mode="before")(
        _blank_to_none
    )

    @field_validator("cost_scope", mode="before")
    @classmethod
    def scope_default(cls, value):
        return CostScope.ALL if value is None or value == "" else value

    @field_validator("scholarship_type", mode="before")
    @classmethod
    def type_not_null(cls, value):
        if value is None:
            raise ValueError("Choose a scholarship type.")
        return value

    @field_validator("scholarship_duration_years", mode="before")
    @classmethod
    def duration_from_text(cls, value):
        # HTML <select> values arrive as text: "" = not set, "2" = 2 years.
        if isinstance(value, str):
            value = value.strip()
            if value == "":
                return None
            if value.isdigit():
                return int(value)
        return value


class Offer(BaseModel):
    """An offer as returned by the API. Money is sent as a string ("60000.00")."""

    id: UUID
    school_id: UUID
    scholarship_type: ScholarshipType
    scholarship_conditions: str | None
    minimum_renewal_gpa: Gpa
    scholarship_duration_years: int | None
    deposit_amount: Money
    notes: str | None
    cost_scope: CostScope = CostScope.ALL
    created_at: datetime
    updated_at: datetime


# ------------------------------------------------------------------ costs

COST_FIELDS = (
    # Expenses
    "tuition", "mandatory_fees", "housing", "food", "transportation",
    "health_insurance", "other_expenses",
    # Gift aid
    "scholarship_amount", "additional_grants",
    # What the student plans to pay themselves
    "personal_contribution",
)


class YearCosts(BaseModel):
    """One academic year of costs and aid. Every amount may be blank (unknown)."""

    model_config = ConfigDict(extra="forbid")

    academic_year: int = Field(ge=1, le=3, strict=True)
    tuition: Money = None
    mandatory_fees: Money = None
    housing: Money = None
    food: Money = None
    transportation: Money = None
    health_insurance: Money = None
    other_expenses: Money = None
    scholarship_amount: Money = None
    additional_grants: Money = None
    personal_contribution: Money = None


class CostsInput(BaseModel):
    """Body for PUT /api/schools/{id}/costs: exactly Years 1, 2 and 3."""

    model_config = ConfigDict(extra="forbid")

    years: list[YearCosts] = Field(min_length=3, max_length=3)

    @field_validator("years")
    @classmethod
    def one_of_each_year(cls, years: list[YearCosts]) -> list[YearCosts]:
        if sorted(y.academic_year for y in years) != [1, 2, 3]:
            raise ValueError("Send exactly one entry each for Years 1, 2 and 3.")
        return sorted(years, key=lambda y: y.academic_year)


class Costs(BaseModel):
    """
    Response for GET/PUT /api/schools/{id}/costs. Always lists Years 1–3;
    a year with nothing saved has every amount null. `saved` is false until
    costs have been saved at least once.
    """

    saved: bool
    years: list[YearCosts]
    updated_at: datetime | None = None


# --------------------------------------------- published cost of attendance

EXPENSE_FIELDS = COST_FIELDS[:7]  # tuition … other_expenses (never aid or contribution)

TUITION_CATEGORY_LABELS = {
    "all": "All students",
    "resident": "In-state resident",
    "nonresident": "Out-of-state",
    "quebec": "Quebec resident",
    "canadian": "Canadian (outside Quebec)",
    "domestic": "Canadian student",
    "international": "International student",
}


class PublishedCostOption(BaseModel):
    """One tuition category from a school's published one-year cost of attendance."""

    tuition_category: str
    label: str
    tuition: Money = None
    mandatory_fees: Money = None
    housing: Money = None
    food: Money = None
    transportation: Money = None
    health_insurance: Money = None
    other_expenses: Money = None
    source_url: str
    notes: str | None = None


class PublishedCosts(BaseModel):
    """
    Response for GET /api/schools/{id}/published-costs: reference figures the
    form can prefill. Read-only; the user's own numbers live in annual_costs.
    """

    coa_year: str
    currency: str
    options: list[PublishedCostOption]
