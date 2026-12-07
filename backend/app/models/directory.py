"""
Schemas for the shared law school directory (read-only reference data).

The directory lists ABA-approved U.S. law schools and Canadian law
faculties. Users pick from it to autofill a school; they never edit it.
"""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel

Country = Literal["US", "CA"]


class DirectoryBadge(BaseModel):
    """The few fields needed to draw a school's monogram badge."""

    short_name: str
    primary_color: str
    secondary_color: str


class DirectorySchool(DirectoryBadge):
    """One directory entry as returned by GET /api/directory."""

    id: UUID
    name: str
    university: str | None
    city: str
    region: str
    country: Country
    website_url: str | None
    colors_verified: bool
