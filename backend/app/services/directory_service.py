"""
Searching the shared law school directory.

Search works on `search_text`, a lower-case, accent-free copy of the
school's name, abbreviation, university, city and state/province that the
seed script computes. Each word the user types must appear somewhere in
it, so "texas austin" and "ut austin" both find the University of Texas.
"""

import re
import unicodedata
from uuid import UUID

from fastapi.exceptions import RequestValidationError
from supabase import Client

from app.models.directory import DirectorySchool
from app.services.db_errors import database_errors

DIRECTORY_COLUMNS = (
    "id, name, short_name, university, city, region, country, website_url, "
    "primary_color, secondary_color, colors_verified"
)
MAX_RESULTS = 25
MAX_WORDS = 6


def normalize_query(text: str) -> list[str]:
    """'Université  Laval!' -> ['universite', 'laval']"""
    decomposed = unicodedata.normalize("NFKD", text)
    plain = "".join(ch for ch in decomposed if not unicodedata.combining(ch)).lower()
    # Keep letters, digits, apostrophes and hyphens; everything else splits words.
    # This also removes % and _ which are wildcards in SQL LIKE patterns.
    words = re.findall(r"[a-z0-9'\-]+", plain)
    return words[:MAX_WORDS]


def search_directory(
    db: Client, q: str = "", country: str | None = None, limit: int = MAX_RESULTS
) -> list[DirectorySchool]:
    query = db.table("law_school_directory").select(DIRECTORY_COLUMNS)
    if country:
        query = query.eq("country", country)
    for word in normalize_query(q):
        query = query.ilike("search_text", f"%{word}%")
    with database_errors():
        rows = query.order("name").limit(min(limit, MAX_RESULTS)).execute().data
    return [DirectorySchool.model_validate(row) for row in rows]


def get_directory_school(db: Client, directory_id: UUID) -> DirectorySchool | None:
    with database_errors():
        rows = (
            db.table("law_school_directory")
            .select(DIRECTORY_COLUMNS)
            .eq("id", str(directory_id))
            .execute()
            .data
        )
    return DirectorySchool.model_validate(rows[0]) if rows else None


def require_directory_school(db: Client, directory_id: UUID) -> DirectorySchool:
    """Used when a user links their school to a directory entry."""
    school = get_directory_school(db, directory_id)
    if school is None:
        # Reported like any other field error (422 with a per-field message).
        raise RequestValidationError(
            [
                {
                    "loc": ("body", "directory_school_id"),
                    "msg": "That school is not in the directory. Pick one from the list or enter it manually.",
                    "type": "value_error",
                }
            ]
        )
    return school
