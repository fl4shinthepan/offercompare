"""
Pydantic schemas for law schools.

A "schema" describes the exact shape of JSON the API accepts or returns.
FastAPI uses these classes to validate incoming requests automatically:
if a field is missing, too long, or the wrong type, the request is rejected
with HTTP 422 before our code even runs.

`extra="forbid"` means unknown fields are rejected. That matters for
security: a browser cannot sneak in `"user_id": "<someone else>"`.
"""

from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.directory import Country, DirectoryBadge


class AdmissionStatus(StrEnum):
    PLANNING_TO_APPLY = "Planning to Apply"
    APPLIED = "Applied"
    UNDER_REVIEW = "Under Review"
    ACCEPTED = "Accepted"
    WAITLISTED = "Waitlisted"
    REJECTED = "Rejected"
    WITHDRAWN = "Withdrawn"


def _blank_to_none(value):
    """Treat "" and whitespace-only strings as 'not provided'."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


class _SchoolFields(BaseModel):
    """Optional fields shared by create and update requests."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    website_url: str | None = Field(default=None, max_length=500)
    admission_status: AdmissionStatus | None = None
    offer_received_date: date | None = None
    deposit_deadline: date | None = None
    notes: str | None = Field(default=None, max_length=5000)
    # Set when the school was picked from the directory; null for manual entries.
    directory_school_id: UUID | None = None
    country: Country | None = None

    _blank_strings = field_validator("city", "state", "website_url", "notes", mode="before")(
        _blank_to_none
    )

    @field_validator("website_url")
    @classmethod
    def normalize_website(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if " " in value:
            raise ValueError("Enter a valid website address.")
        # Accept "law.example.edu" and store it as "https://law.example.edu".
        if not value.lower().startswith(("http://", "https://")):
            value = f"https://{value}"
        host = value.split("://", 1)[1].split("/", 1)[0]
        if "." not in host:
            raise ValueError("Enter a valid website address.")
        return value


class SchoolCreate(_SchoolFields):
    """Body for POST /api/schools."""

    name: str = Field(min_length=1, max_length=200)
    admission_status: AdmissionStatus = AdmissionStatus.PLANNING_TO_APPLY


class SchoolUpdate(_SchoolFields):
    """
    Body for PATCH /api/schools/{id}. Every field is optional; only the
    fields that are sent get changed. Sending null clears an optional field.
    """

    name: str | None = Field(default=None, min_length=1, max_length=200)

    @field_validator("name")
    @classmethod
    def name_not_null(cls, value: str | None) -> str | None:
        # A school must always have a name, so explicit null is rejected.
        if value is None:
            raise ValueError("School name is required.")
        return value

    @field_validator("admission_status", mode="before")
    @classmethod
    def status_not_null(cls, value):
        if value is None:
            raise ValueError("Admission status is required.")
        return value


class School(BaseModel):
    """A school as returned by the API."""

    id: UUID
    name: str
    city: str | None
    state: str | None
    website_url: str | None
    admission_status: AdmissionStatus
    offer_received_date: date | None
    deposit_deadline: date | None
    notes: str | None
    directory_school_id: UUID | None = None
    country: Country | None = None
    # Badge colors from the linked directory entry (null for manual entries).
    directory: DirectoryBadge | None = None
    created_at: datetime
    updated_at: datetime


class UpcomingDeadline(BaseModel):
    school_id: UUID
    school_name: str
    deposit_deadline: date
    days_remaining: int


class DashboardSummary(BaseModel):
    total_schools: int
    total_offers: int
    accepted_schools: int
    conditional_scholarships: int
    # Lowest complete three-year net cost among U.S. schools ("150000.00"), or null.
    lowest_three_year_net_cost: str | None
    lowest_net_cost_school_id: UUID | None = None
    lowest_net_cost_school_name: str | None = None
    upcoming_deadlines: list[UpcomingDeadline]
