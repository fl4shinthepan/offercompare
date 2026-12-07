"""
Unit tests for the law school API: validation, CRUD behaviour, error
handling and the dashboard summary. Uses the in-memory FakeDb.
"""

import time
import uuid
from datetime import date, timedelta

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings, get_settings
from app.main import app
from app.models.schools import SchoolCreate, SchoolUpdate
from app.security import auth
from app.services import school_service
from app.services.supabase_service import get_user_db
from tests.fakes import FakeDb

TEST_URL = "https://example-project.supabase.co"
SETTINGS = Settings(
    app_name="OfferCompare API", app_version="test", environment="test",
    allowed_origins=["http://localhost:3000"],
    supabase_url=TEST_URL, supabase_publishable_key="sb_publishable_test_placeholder",
)
KEY = ec.generate_private_key(ec.SECP256R1())
ID1, ID2, ID3, ID4 = (str(uuid.uuid4()) for _ in range(4))


def token() -> str:
    now = int(time.time())
    return jwt.encode(
        {"sub": str(uuid.uuid4()), "role": "authenticated", "aud": "authenticated",
         "iss": f"{TEST_URL}/auth/v1", "iat": now, "exp": now + 3600},
        KEY, algorithm="ES256",
    )


@pytest.fixture
def db():
    return FakeDb()


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setattr(auth, "_signing_key_for", lambda t, s: KEY.public_key())
    app.dependency_overrides[get_settings] = lambda: SETTINGS
    # Keep the real auth check: get_user_db still depends on get_current_user.
    original = get_user_db

    def fake_user_db(user=Depends(auth.get_current_user)):
        return db

    app.dependency_overrides[original] = fake_user_db
    c = TestClient(app)
    c.headers["Authorization"] = f"Bearer {token()}"
    yield c
    app.dependency_overrides.clear()


# ------------------------------------------------------------ models

def test_create_requires_name():
    with pytest.raises(ValidationError):
        SchoolCreate(name="   ")


def test_create_defaults_status_and_blanks_become_none():
    school = SchoolCreate(name=" Sample Law School A ", city="", notes="  ")
    assert school.name == "Sample Law School A"
    assert school.admission_status == "Planning to Apply"
    assert school.city is None and school.notes is None


def test_website_gets_https_prefix():
    assert SchoolCreate(name="X", website_url="law.example.edu").website_url == "https://law.example.edu"
    assert SchoolCreate(name="X", website_url="http://law.example.edu").website_url == "http://law.example.edu"


@pytest.mark.parametrize("bad", ["not a url", "localhost", "javascript:alert(1)"])
def test_invalid_websites_rejected(bad):
    with pytest.raises(ValidationError):
        SchoolCreate(name="X", website_url=bad)


def test_invalid_status_rejected():
    with pytest.raises(ValidationError):
        SchoolCreate(name="X", admission_status="Maybe")


def test_unknown_fields_rejected_so_user_id_cannot_be_set():
    with pytest.raises(ValidationError):
        SchoolCreate(name="X", user_id=str(uuid.uuid4()))


def test_update_cannot_null_out_name_or_status():
    with pytest.raises(ValidationError):
        SchoolUpdate(name=None)
    with pytest.raises(ValidationError):
        SchoolUpdate(admission_status=None)


def test_update_only_includes_sent_fields():
    update = SchoolUpdate(city="Austin")
    assert update.model_dump(exclude_unset=True) == {"city": "Austin"}


# ------------------------------------------------------------ API

def test_requires_authentication(db, monkeypatch):
    monkeypatch.setattr(auth, "_signing_key_for", lambda t, s: KEY.public_key())
    app.dependency_overrides[get_settings] = lambda: SETTINGS
    try:
        response = TestClient(app).get("/api/schools")
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 401


def test_create_list_get_update_delete(client):
    created = client.post("/api/schools", json={
        "name": "Sample Law School A", "city": "Austin", "state": "TX",
        "admission_status": "Accepted", "deposit_deadline": "2027-04-15",
    })
    assert created.status_code == 201
    school = created.json()
    assert school["name"] == "Sample Law School A"
    assert school["deposit_deadline"] == "2027-04-15"

    listed = client.get("/api/schools").json()
    assert [s["id"] for s in listed] == [school["id"]]

    assert client.get(f"/api/schools/{school['id']}").json()["city"] == "Austin"

    patched = client.patch(f"/api/schools/{school['id']}", json={"admission_status": "Waitlisted", "city": None})
    assert patched.status_code == 200
    assert patched.json()["admission_status"] == "Waitlisted"
    assert patched.json()["city"] is None
    assert patched.json()["name"] == "Sample Law School A"  # untouched

    assert client.delete(f"/api/schools/{school['id']}").status_code == 204
    assert client.get(f"/api/schools/{school['id']}").status_code == 404


def test_missing_school_returns_404(client):
    missing = uuid.uuid4()
    assert client.get(f"/api/schools/{missing}").status_code == 404
    assert client.patch(f"/api/schools/{missing}", json={"city": "X"}).status_code == 404
    assert client.delete(f"/api/schools/{missing}").status_code == 404


def test_malformed_school_id_returns_422(client):
    assert client.get("/api/schools/not-a-uuid").status_code == 422


def test_validation_errors_are_readable(client):
    response = client.post("/api/schools", json={"name": "", "website_url": "nope"})
    assert response.status_code == 422
    body = response.json()
    assert body["detail"] == "Please correct the highlighted fields."
    assert set(body["errors"]) == {"name", "website_url"}
    assert body["errors"]["website_url"] == "Enter a valid website address."


def test_database_errors_are_not_leaked(client, db):
    db.fail_with = {"code": "XX000", "message": "internal secret detail"}
    response = client.get("/api/schools")
    assert response.status_code == 502
    assert "secret" not in response.text


def test_check_constraint_maps_to_422(client, db):
    db.fail_with = {"code": "23514", "message": "violates check constraint"}
    assert client.post("/api/schools", json={"name": "X"}).status_code == 422


# ------------------------------------------------------------ dashboard

def test_dashboard_summary_counts_and_deadlines(db):
    today = date(2027, 3, 1)
    db.tables["schools"] = [
        {"id": ID1, "name": "A", "admission_status": "Accepted", "deposit_deadline": "2027-04-15"},
        {"id": ID2, "name": "B", "admission_status": "Accepted", "deposit_deadline": "2027-03-10"},
        {"id": ID3, "name": "C", "admission_status": "Applied", "deposit_deadline": "2027-02-01"},  # past
        {"id": ID4, "name": "D", "admission_status": "Waitlisted", "deposit_deadline": None},
    ]
    db.tables["offers"] = [
        {"id": "o1", "scholarship_type": "Conditional"},
        {"id": "o2", "scholarship_type": "Guaranteed"},
    ]
    summary = school_service.dashboard_summary(db, today=today)
    assert summary.total_schools == 4
    assert summary.accepted_schools == 2
    assert summary.total_offers == 2
    assert summary.conditional_scholarships == 1
    assert [d.school_name for d in summary.upcoming_deadlines] == ["B", "A"]
    assert summary.upcoming_deadlines[0].days_remaining == 9


def test_dashboard_endpoint_empty(client):
    body = client.get("/api/dashboard").json()
    assert body["total_schools"] == 0
    assert body["upcoming_deadlines"] == []
    assert body["lowest_three_year_net_cost"] is None


def test_deadline_today_counts_as_upcoming(db):
    today = date.today()
    db.tables["schools"] = [{"id": ID1, "name": "A", "admission_status": "Accepted",
                             "deposit_deadline": today.isoformat()}]
    db.tables["offers"] = []
    summary = school_service.dashboard_summary(db, today=today)
    assert summary.upcoming_deadlines[0].days_remaining == 0
    assert today + timedelta(days=1) > summary.upcoming_deadlines[0].deposit_deadline
