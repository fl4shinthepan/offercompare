"""
Database operations for law schools.

Every function receives `db`, a Supabase client that acts AS the signed-in
user (see supabase_service.py). Row Level Security therefore limits every
query to that user's rows automatically: another user's school simply
looks like it doesn't exist, which we report as 404.

`user_id` is never taken from the request. The database fills it in from
the verified token (column default `auth.uid()`), and the RLS insert
policy rejects anything else.
"""

from datetime import date
from uuid import UUID

from fastapi import HTTPException
from supabase import Client

from app.models.schools import (
    DashboardSummary,
    School,
    SchoolCreate,
    SchoolUpdate,
    UpcomingDeadline,
)
from app.services.db_errors import database_errors
from app.services.directory_service import require_directory_school

SCHOOL_COLUMNS = (
    "id, name, city, state, website_url, admission_status, offer_received_date, "
    "deposit_deadline, notes, directory_school_id, country, created_at, updated_at, "
    # Embedded lookup: PostgREST follows the foreign key and returns the
    # linked directory entry's badge fields as a nested "directory" object.
    "directory:law_school_directory(short_name, primary_color, secondary_color)"
)


def _not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="School not found.")


def list_schools(db: Client) -> list[School]:
    with database_errors():
        rows = (
            db.table("schools")
            .select(SCHOOL_COLUMNS)
            .order("created_at", desc=True)
            .execute()
            .data
        )
    return [School.model_validate(row) for row in rows]


def get_school(db: Client, school_id: UUID) -> School:
    with database_errors():
        rows = db.table("schools").select(SCHOOL_COLUMNS).eq("id", str(school_id)).execute().data
    if not rows:
        raise _not_found()
    return School.model_validate(rows[0])


def create_school(db: Client, data: SchoolCreate) -> School:
    if data.directory_school_id:
        require_directory_school(db, data.directory_school_id)
    payload = data.model_dump(mode="json")
    with database_errors():
        rows = db.table("schools").insert(payload).execute().data
    # Re-read so the response includes the embedded directory badge.
    return get_school(db, rows[0]["id"])


def update_school(db: Client, school_id: UUID, data: SchoolUpdate) -> School:
    # exclude_unset: only change the fields the client actually sent.
    payload = data.model_dump(mode="json", exclude_unset=True)
    if not payload:
        return get_school(db, school_id)
    if data.directory_school_id:
        require_directory_school(db, data.directory_school_id)
    with database_errors():
        rows = db.table("schools").update(payload).eq("id", str(school_id)).execute().data
    if not rows:
        raise _not_found()
    return get_school(db, school_id)


def delete_school(db: Client, school_id: UUID) -> None:
    """Deletes the school; its offer and annual costs cascade in the database."""
    with database_errors():
        rows = db.table("schools").delete().eq("id", str(school_id)).execute().data
    if not rows:
        raise _not_found()


def dashboard_summary(db: Client, today: date | None = None) -> DashboardSummary:
    today = today or date.today()
    with database_errors():
        schools = (
            db.table("schools")
            .select("id, name, country, admission_status, deposit_deadline")
            .execute()
            .data
        )
        offers = db.table("offers").select("id, scholarship_type").execute().data

    upcoming = []
    for school in schools:
        deadline = school.get("deposit_deadline")
        if not deadline:
            continue
        deadline_date = date.fromisoformat(deadline)
        if deadline_date >= today:
            upcoming.append(
                UpcomingDeadline(
                    school_id=school["id"],
                    school_name=school["name"],
                    deposit_deadline=deadline_date,
                    days_remaining=(deadline_date - today).days,
                )
            )
    upcoming.sort(key=lambda d: d.deposit_deadline)

    # Imported here to avoid a circular import (summary_service imports get_school).
    from app.services.summary_service import lowest_three_year_net_cost

    lowest = lowest_three_year_net_cost(db, schools)

    return DashboardSummary(
        total_schools=len(schools),
        total_offers=len(offers),
        accepted_schools=sum(1 for s in schools if s["admission_status"] == "Accepted"),
        conditional_scholarships=sum(1 for o in offers if o["scholarship_type"] == "Conditional"),
        lowest_three_year_net_cost=f"{lowest[0]:.2f}" if lowest else None,
        lowest_net_cost_school_id=lowest[1]["id"] if lowest else None,
        lowest_net_cost_school_name=lowest[1]["name"] if lowest else None,
        upcoming_deadlines=upcoming[:5],
    )
