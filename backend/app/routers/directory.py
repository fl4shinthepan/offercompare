"""
Law school directory routes (read-only, signed-in users only).

  GET /api/directory?q=texas&country=US   search (max 25 results)
  GET /api/directory/{directory_id}       one entry
"""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from supabase import Client

from app.models.directory import Country, DirectorySchool
from app.services import directory_service
from app.services.supabase_service import get_user_db

router = APIRouter(prefix="/api", tags=["directory"])


@router.get("/directory", response_model=list[DirectorySchool])
def search_directory(
    q: Annotated[str, Query(max_length=100)] = "",
    country: Country | None = None,
    db: Client = Depends(get_user_db),
):
    return directory_service.search_directory(db, q, country)


@router.get("/directory/{directory_id}", response_model=DirectorySchool)
def get_directory_school(directory_id: UUID, db: Client = Depends(get_user_db)):
    school = directory_service.get_directory_school(db, directory_id)
    if school is None:
        raise HTTPException(status_code=404, detail="Directory school not found.")
    return school
