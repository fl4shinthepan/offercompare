"""
Law school CRUD routes.

  GET    /api/schools              list my schools
  POST   /api/schools              add a school
  GET    /api/schools/{school_id}  view one school
  PATCH  /api/schools/{school_id}  change some fields
  DELETE /api/schools/{school_id}  delete (offer and costs cascade)
  GET    /api/dashboard            summary numbers for the dashboard

Every route depends on `get_user_db`, which first verifies the access
token (401 if missing/invalid) and then returns a database client acting
as that user. `school_id: UUID` makes FastAPI reject malformed IDs (422).
"""

from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from supabase import Client

from app.models.schools import DashboardSummary, School, SchoolCreate, SchoolUpdate
from app.services import school_service
from app.services.supabase_service import get_user_db

router = APIRouter(prefix="/api", tags=["schools"])


@router.get("/schools", response_model=list[School])
def list_schools(db: Client = Depends(get_user_db)):
    return school_service.list_schools(db)


@router.post("/schools", response_model=School, status_code=status.HTTP_201_CREATED)
def create_school(data: SchoolCreate, db: Client = Depends(get_user_db)):
    return school_service.create_school(db, data)


@router.get("/schools/{school_id}", response_model=School)
def get_school(school_id: UUID, db: Client = Depends(get_user_db)):
    return school_service.get_school(db, school_id)


@router.patch("/schools/{school_id}", response_model=School)
def update_school(school_id: UUID, data: SchoolUpdate, db: Client = Depends(get_user_db)):
    return school_service.update_school(db, school_id, data)


@router.delete("/schools/{school_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_school(school_id: UUID, db: Client = Depends(get_user_db)):
    school_service.delete_school(db, school_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/dashboard", response_model=DashboardSummary)
def dashboard(db: Client = Depends(get_user_db)):
    return school_service.dashboard_summary(db)
