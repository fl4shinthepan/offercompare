"""
LIVE integration tests against the real Supabase project in backend/.env.

Skipped by default. Run with:

    RUN_LIVE_TESTS=1 pytest tests/integration -v

What they prove
  * Sign-up returns a session immediately (no email confirmation).
  * Email + password login works.
  * FastAPI verifies REAL Supabase tokens through the JWKS endpoint.
  * Row Level Security keeps users' data separate, including attempts to
    read, change, delete, or attach records to another user's data.
  * Signing out revokes the refresh token.

Test accounts are fictional. Their generated passwords are stored only in
backend/.test-accounts.local.json (git-ignored) so reruns reuse them instead
of creating new users each time.
"""

import json
import os
import secrets
import string
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError
from supabase import Client, ClientOptions, create_client

from app.config import get_settings
from app.main import app
from app.security.auth import verify_access_token

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_LIVE_TESTS") != "1", reason="Set RUN_LIVE_TESTS=1 to run live Supabase tests."
)

ACCOUNTS_FILE = Path(__file__).resolve().parents[2] / ".test-accounts.local.json"
TEST_SCHOOL_PREFIX = "[TEST] Sample Law School"


def _random_password() -> str:
    alphabet = string.ascii_letters + string.digits
    core = "".join(secrets.choice(alphabet) for _ in range(20))
    return f"Aa1{core}"  # guarantees upper, lower and digit


def _anon_client() -> Client:
    s = get_settings()
    return create_client(
        s.supabase_url,
        s.supabase_publishable_key,
        ClientOptions(auto_refresh_token=False, persist_session=False),
    )


def _user_db(access_token: str) -> Client:
    s = get_settings()
    return create_client(
        s.supabase_url,
        s.supabase_publishable_key,
        ClientOptions(
            headers={"Authorization": f"Bearer {access_token}"},
            auto_refresh_token=False,
            persist_session=False,
        ),
    )


def _load_or_create_accounts() -> dict:
    """Return {"a": {...}, "b": {...}, "created_now": bool}."""
    if ACCOUNTS_FILE.exists():
        data = json.loads(ACCOUNTS_FILE.read_text())
        data["created_now"] = False
        return data

    tag = secrets.token_hex(4)
    data = {}
    for label in ("a", "b"):
        email = f"offercompare.test.{label}.{tag}@example.com"
        password = _random_password()
        response = _anon_client().auth.sign_up({"email": email, "password": password})
        # No email confirmation: sign-up must return an active session.
        assert response.session is not None, "Sign-up returned no session; is 'Confirm email' still on?"
        assert response.user is not None and response.user.email == email
        data[label] = {"email": email, "password": password}

    ACCOUNTS_FILE.write_text(json.dumps(data, indent=2))
    data["created_now"] = True
    return data


def _login(account: dict):
    client = _anon_client()
    response = client.auth.sign_in_with_password(
        {"email": account["email"], "password": account["password"]}
    )
    assert response.session is not None
    return client, response.session


@pytest.fixture(scope="module")
def accounts():
    return _load_or_create_accounts()


@pytest.fixture(scope="module")
def sessions(accounts):
    _, session_a = _login(accounts["a"])
    _, session_b = _login(accounts["b"])
    return {"a": session_a, "b": session_b}


@pytest.fixture(scope="module")
def api():
    # Uses the real settings, so tokens are checked against the real JWKS.
    return TestClient(app)


@pytest.fixture(scope="module")
def school_a(sessions):
    """Create one school for user A; clean up afterwards."""
    db = _user_db(sessions["a"].access_token)
    db.table("schools").delete().like("name", f"{TEST_SCHOOL_PREFIX}%").execute()
    row = (
        db.table("schools")
        .insert({"name": f"{TEST_SCHOOL_PREFIX} A", "admission_status": "Accepted"})
        .execute()
        .data[0]
    )
    yield row
    db.table("schools").delete().like("name", f"{TEST_SCHOOL_PREFIX}%").execute()


# ---------------------------------------------------------------- auth

def test_signup_gives_immediate_session(accounts):
    # Passes on first run (asserted inside sign-up) and on reruns (accounts exist).
    assert accounts["a"]["email"] != accounts["b"]["email"]


def test_password_login_returns_session(sessions):
    assert sessions["a"].access_token and sessions["a"].refresh_token


def test_wrong_password_is_rejected(accounts):
    with pytest.raises(Exception):
        _anon_client().auth.sign_in_with_password(
            {"email": accounts["a"]["email"], "password": "Wrong-password-123"}
        )


def test_backend_verifies_real_supabase_token(sessions, accounts):
    user = verify_access_token(sessions["a"].access_token, get_settings())
    assert user.email == accounts["a"]["email"]


def test_api_me_requires_token(api):
    assert api.get("/api/me").status_code == 401


def test_api_me_with_real_token(api, sessions, accounts):
    response = api.get("/api/me", headers={"Authorization": f"Bearer {sessions['a'].access_token}"})
    assert response.status_code == 200
    assert response.json()["email"] == accounts["a"]["email"]


# ---------------------------------------------------------------- RLS / separation

def test_owner_sees_own_school(sessions, school_a):
    rows = _user_db(sessions["a"].access_token).table("schools").select("id").execute().data
    assert school_a["id"] in [r["id"] for r in rows]


def test_api_counts_only_own_schools(api, sessions, school_a):
    me_a = api.get("/api/me", headers={"Authorization": f"Bearer {sessions['a'].access_token}"}).json()
    me_b = api.get("/api/me", headers={"Authorization": f"Bearer {sessions['b'].access_token}"}).json()
    assert me_a["school_count"] >= 1
    assert me_b["school_count"] == 0


def test_other_user_cannot_read_school(sessions, school_a):
    rows = (
        _user_db(sessions["b"].access_token)
        .table("schools").select("id").eq("id", school_a["id"]).execute().data
    )
    assert rows == []


def test_other_user_cannot_update_school(sessions, school_a):
    db_b = _user_db(sessions["b"].access_token)
    db_b.table("schools").update({"name": "Hacked"}).eq("id", school_a["id"]).execute()
    row = (
        _user_db(sessions["a"].access_token)
        .table("schools").select("name").eq("id", school_a["id"]).execute().data[0]
    )
    assert row["name"] == school_a["name"]


def test_other_user_cannot_delete_school(sessions, school_a):
    _user_db(sessions["b"].access_token).table("schools").delete().eq("id", school_a["id"]).execute()
    rows = (
        _user_db(sessions["a"].access_token)
        .table("schools").select("id").eq("id", school_a["id"]).execute().data
    )
    assert len(rows) == 1


def test_cannot_insert_row_owned_by_someone_else(sessions):
    user_a_id = verify_access_token(sessions["a"].access_token, get_settings()).id
    with pytest.raises(Exception):
        _user_db(sessions["b"].access_token).table("schools").insert(
            {"name": f"{TEST_SCHOOL_PREFIX} forged", "user_id": user_a_id}
        ).execute()


def test_cannot_attach_offer_to_another_users_school(sessions, school_a):
    # B tries to create an offer pointing at A's school. The composite
    # foreign key (school_id, user_id) makes this impossible.
    with pytest.raises(Exception):
        _user_db(sessions["b"].access_token).table("offers").insert(
            {"school_id": school_a["id"]}
        ).execute()


def test_cost_constraints_reject_negative_values_and_duplicates(sessions, school_a):
    db = _user_db(sessions["a"].access_token)
    offer = db.table("offers").insert({"school_id": school_a["id"]}).execute().data[0]
    db.table("annual_costs").insert({"offer_id": offer["id"], "academic_year": 1, "tuition": "60000.00"}).execute()
    with pytest.raises(Exception):  # duplicate Year 1
        db.table("annual_costs").insert({"offer_id": offer["id"], "academic_year": 1}).execute()
    with pytest.raises(Exception):  # negative money
        db.table("annual_costs").insert({"offer_id": offer["id"], "academic_year": 2, "tuition": "-1"}).execute()
    with pytest.raises(Exception):  # year out of range
        db.table("annual_costs").insert({"offer_id": offer["id"], "academic_year": 4}).execute()
    # NULL (unknown) is allowed and stays distinct from 0.
    row = db.table("annual_costs").select("tuition, housing").eq("offer_id", offer["id"]).execute().data[0]
    assert row["tuition"] == 60000 and row["housing"] is None


def test_deleting_school_cascades_to_offer_and_costs(sessions):
    db = _user_db(sessions["a"].access_token)
    school = db.table("schools").insert({"name": f"{TEST_SCHOOL_PREFIX} cascade"}).execute().data[0]
    offer = db.table("offers").insert({"school_id": school["id"]}).execute().data[0]
    db.table("annual_costs").insert({"offer_id": offer["id"], "academic_year": 1}).execute()
    db.table("schools").delete().eq("id", school["id"]).execute()
    assert db.table("offers").select("id").eq("id", offer["id"]).execute().data == []
    assert db.table("annual_costs").select("id").eq("offer_id", offer["id"]).execute().data == []


# ---------------------------------------------------------------- sign out

def test_sign_out_revokes_refresh_token(accounts):
    client, session = _login(accounts["b"])
    client.auth.sign_out()
    with pytest.raises(Exception):
        _anon_client().auth.refresh_session(session.refresh_token)


# ---------------------------------------------------------------- schools API (Phase 3)

def _auth(session) -> dict:
    return {"Authorization": f"Bearer {session.access_token}"}


def test_school_crud_through_api_and_isolation(api, accounts):
    # Fresh logins (the sign-out test above revoked B's earlier session).
    _, session_a = _login(accounts["a"])
    _, session_b = _login(accounts["b"])
    a, b = _auth(session_a), _auth(session_b)

    created = api.post("/api/schools", headers=a, json={
        "name": f"{TEST_SCHOOL_PREFIX} API", "city": "Austin", "state": "TX",
        "website_url": "law.example.edu", "admission_status": "Accepted",
        "deposit_deadline": "2099-04-15",
    })
    assert created.status_code == 201, created.text
    school = created.json()
    school_id = school["id"]
    try:
        assert school["website_url"] == "https://law.example.edu"

        # Owner can list, read and update.
        assert school_id in [s["id"] for s in api.get("/api/schools", headers=a).json()]
        assert api.get(f"/api/schools/{school_id}", headers=a).status_code == 200
        patched = api.patch(f"/api/schools/{school_id}", headers=a, json={"admission_status": "Waitlisted"})
        assert patched.status_code == 200 and patched.json()["admission_status"] == "Waitlisted"

        # Dashboard reflects the new school and its deadline.
        summary = api.get("/api/dashboard", headers=a).json()
        assert summary["total_schools"] >= 1
        assert school_id in [d["school_id"] for d in summary["upcoming_deadlines"]]

        # The other user can't see, change, or delete it: all look like 404.
        assert school_id not in [s["id"] for s in api.get("/api/schools", headers=b).json()]
        assert api.get(f"/api/schools/{school_id}", headers=b).status_code == 404
        assert api.patch(f"/api/schools/{school_id}", headers=b, json={"name": "Hacked"}).status_code == 404
        assert api.delete(f"/api/schools/{school_id}", headers=b).status_code == 404
        assert api.get(f"/api/schools/{school_id}", headers=a).json()["name"] == f"{TEST_SCHOOL_PREFIX} API"

        # Server-side validation also rejects bad input.
        assert api.post("/api/schools", headers=a, json={"name": ""}).status_code == 422
    finally:
        assert api.delete(f"/api/schools/{school_id}", headers=a).status_code == 204
    assert api.get(f"/api/schools/{school_id}", headers=a).status_code == 404


# ---------- law school directory (needs both directory migrations run) ----------

def test_directory_is_readable_but_not_writable(api, accounts):
    user_db, session = _login(accounts["a"])
    headers = _auth(session)

    results = api.get("/api/directory", headers=headers, params={"q": "law"})
    assert results.status_code == 200, results.text
    assert len(results.json()) > 0, "Directory is empty: run the seed migration."
    by_country = api.get("/api/directory", headers=headers, params={"country": "CA"}).json()
    assert by_country and all(s["country"] == "CA" for s in by_country)

    # Signed-in users can't add or change directory rows (no grant / RLS).
    with pytest.raises(APIError):
        user_db.table("law_school_directory").insert({
            "name": "[TEST] Fake Directory School", "short_name": "FDS", "city": "Austin",
            "region": "TX", "country": "US", "primary_color": "#000000",
            "secondary_color": "#FFFFFF", "search_text": "fake",
        }).execute()
    entry = results.json()[0]
    with pytest.raises(APIError):
        user_db.table("law_school_directory").update({"name": "Hacked"}).eq("id", entry["id"]).execute()
    again = api.get(f"/api/directory/{entry['id']}", headers=headers).json()
    assert again["name"] == entry["name"]


def test_anonymous_cannot_read_directory():
    rows = _anon_client().table("law_school_directory").select("id").limit(1)
    with pytest.raises(APIError):
        rows.execute()


def test_school_linked_to_directory_returns_badge(api, accounts):
    _, session = _login(accounts["a"])
    headers = _auth(session)
    entry = api.get("/api/directory", headers=headers, params={"q": "texas"}).json()[0]

    created = api.post("/api/schools", headers=headers, json={
        "name": f"{TEST_SCHOOL_PREFIX} Linked", "city": entry["city"], "state": entry["region"],
        "country": entry["country"], "directory_school_id": entry["id"],
    })
    assert created.status_code == 201, created.text
    school = created.json()
    try:
        assert school["directory_school_id"] == entry["id"]
        assert school["directory"] == {
            "short_name": entry["short_name"],
            "primary_color": entry["primary_color"],
            "secondary_color": entry["secondary_color"],
        }
        bogus = api.post("/api/schools", headers=headers, json={
            "name": f"{TEST_SCHOOL_PREFIX} Bogus", "directory_school_id": "00000000-0000-4000-8000-000000000000",
        })
        assert bogus.status_code == 422
    finally:
        assert api.delete(f"/api/schools/{school['id']}", headers=headers).status_code == 204


# ---------------------------------------------------------------- offers and costs API (Phase 4)

def test_offer_and_costs_through_api_and_isolation(api, accounts):
    _, session_a = _login(accounts["a"])
    _, session_b = _login(accounts["b"])
    a, b = _auth(session_a), _auth(session_b)

    created = api.post("/api/schools", headers=a, json={"name": f"{TEST_SCHOOL_PREFIX} Offer"})
    assert created.status_code == 201, created.text
    school_id = created.json()["id"]
    try:
        assert api.get(f"/api/schools/{school_id}/offer", headers=a).json() is None
        offer = api.put(f"/api/schools/{school_id}/offer", headers=a, json={
            "scholarship_type": "Conditional", "minimum_renewal_gpa": "3.1",
            "scholarship_duration_years": 3, "deposit_amount": "1,500.50",
            "cost_scope": "tuition_only",
        })
        assert offer.status_code == 200, offer.text
        assert offer.json()["deposit_amount"] == "1500.50"
        assert offer.json()["cost_scope"] == "tuition_only"
        assert offer.json()["minimum_renewal_gpa"] == "3.10"

        years = [
            {"academic_year": 1, "tuition": "60000", "other_expenses": "20000.10",
             "scholarship_amount": "30000", "additional_grants": "0"},
            {"academic_year": 2, "tuition": "60000", "scholarship_amount": "30000"},
            {"academic_year": 3, "tuition": "60000", "scholarship_amount": ""},
        ]
        saved = api.put(f"/api/schools/{school_id}/costs", headers=a, json={"years": years})
        assert saved.status_code == 200, saved.text
        # Re-save to prove the upsert updates instead of duplicating.
        years[0]["tuition"] = "61000.99"
        assert api.put(f"/api/schools/{school_id}/costs", headers=a, json={"years": years}).status_code == 200

        costs = api.get(f"/api/schools/{school_id}/costs", headers=a).json()
        y1, _, y3 = costs["years"]
        assert costs["saved"] is True
        assert y1["tuition"] == "61000.99" and y1["other_expenses"] == "20000.10"
        assert y1["additional_grants"] == "0.00"            # confirmed $0 stays 0
        assert y1["housing"] is None and y3["scholarship_amount"] is None  # unknown stays null

        # Calculated summary (cost_scope is tuition_only, so living costs aren't counted).
        calc = api.get(f"/api/schools/{school_id}/summary", headers=a).json()
        assert calc["has_costs"] is True and calc["cost_scope"] == "tuition_only"
        assert calc["years"][0]["expenses"]["value"] == "61000.99"  # tuition; fees blank
        assert {"academic_year": 1, "field": "mandatory_fees"} in calc["years"][0]["expenses"]["missing"]
        assert calc["years"][0]["net_cost"]["value"] == "31000.99"
        assert calc["three_year"]["net_cost"]["complete"] is False
        assert api.get(f"/api/schools/{school_id}/summary", headers=b).status_code == 404

        # Dashboard counts the conditional offer.
        summary = api.get("/api/dashboard", headers=a).json()
        assert summary["conditional_scholarships"] >= 1

        # User B can't read or overwrite A's offer or costs.
        assert api.get(f"/api/schools/{school_id}/offer", headers=b).status_code == 404
        assert api.put(f"/api/schools/{school_id}/offer", headers=b, json={}).status_code == 404
        assert api.get(f"/api/schools/{school_id}/costs", headers=b).status_code == 404
        assert api.put(f"/api/schools/{school_id}/costs", headers=b, json={"years": years}).status_code == 404
        assert api.get(f"/api/schools/{school_id}/offer", headers=a).json()["scholarship_type"] == "Conditional"

        # Negative amounts are rejected before reaching the database.
        years[1]["housing"] = "-1"
        assert api.put(f"/api/schools/{school_id}/costs", headers=a, json={"years": years}).status_code == 422
    finally:
        # Deleting the school cascades to the offer and its costs.
        assert api.delete(f"/api/schools/{school_id}", headers=a).status_code == 204


# ---------- published cost of attendance (needs the two law_school_costs SQL files run) ----------

def test_published_costs_readable_not_writable_and_prefill_endpoint(api, accounts):
    user_db, session = _login(accounts["a"])
    headers = _auth(session)

    rows = user_db.table("law_school_costs").select("directory_school_id, tuition_category").limit(1).execute().data
    assert rows, "law_school_costs is empty: run the seed migration."
    with pytest.raises(APIError):
        user_db.table("law_school_costs").update({"tuition": 0}).eq(
            "directory_school_id", rows[0]["directory_school_id"]
        ).execute()
    with pytest.raises(APIError):
        _anon_client().table("law_school_costs").select("id").limit(1).execute()

    entry = api.get(f"/api/directory/{rows[0]['directory_school_id']}", headers=headers).json()
    created = api.post("/api/schools", headers=headers, json={
        "name": f"{TEST_SCHOOL_PREFIX} Published", "directory_school_id": entry["id"],
        "country": entry["country"],
    })
    assert created.status_code == 201, created.text
    school_id = created.json()["id"]
    try:
        published = api.get(f"/api/schools/{school_id}/published-costs", headers=headers)
        assert published.status_code == 200, published.text
        body = published.json()
        assert body["currency"] == ("USD" if entry["country"] == "US" else "CAD")
        assert body["options"] and all(o["source_url"].startswith("http") for o in body["options"])
    finally:
        assert api.delete(f"/api/schools/{school_id}", headers=headers).status_code == 204


# ---------------------------------------------------------------- comparison API (Phase 6)

def test_comparison_through_api_and_isolation(api, accounts):
    _, session_a = _login(accounts["a"])
    _, session_b = _login(accounts["b"])
    a, b = _auth(session_a), _auth(session_b)
    zeros = {f: "0" for f in ("mandatory_fees", "housing", "food", "transportation",
                              "health_insurance", "additional_grants", "personal_contribution")}
    demo = {  # PROJECT_SPEC §14 (fictional)
        "A": {"tuition": "60000", "other_expenses": "20000", "scholarship_amount": "30000"},
        "B": {"tuition": "50000", "other_expenses": "25000", "scholarship_amount": "20000"},
    }
    ids = {}
    try:
        for label, amounts in demo.items():
            created = api.post("/api/schools", headers=a, json={"name": f"{TEST_SCHOOL_PREFIX} Compare {label}"})
            assert created.status_code == 201, created.text
            ids[label] = created.json()["id"]
            assert api.put(f"/api/schools/{ids[label]}/offer", headers=a, json={}).status_code == 200
            years = [{"academic_year": n, **zeros, **amounts} for n in (1, 2, 3)]
            saved = api.put(f"/api/schools/{ids[label]}/costs", headers=a, json={"years": years})
            assert saved.status_code == 200, saved.text

        body = api.post("/api/comparisons", headers=a, json={"school_ids": [ids["A"], ids["B"]]}).json()
        nets = [s["three_year"]["net_cost"]["value"] for s in body["schools"]]
        assert nets == ["150000.00", "165000.00"]
        assert body["lowest_net_cost_school_ids"] == [ids["A"]]

        # Phase 7: scenario B on School A, without changing the saved offer.
        scenario = api.post("/api/scenarios/calculate", headers=a,
                            json={"school_id": ids["A"], "scenario": "lost_after_year_1"})
        assert scenario.status_code == 200, scenario.text
        assert scenario.json()["revised"]["net_cost"]["value"] == "210000.00"
        saved = api.get(f"/api/schools/{ids['A']}/costs", headers=a).json()
        assert [y["scholarship_amount"] for y in saved["years"]] == ["30000.00"] * 3
        assert api.post("/api/scenarios/calculate", headers=b,
                        json={"school_id": ids["A"], "scenario": "original"}).status_code == 404

        # User B can't compare (or see) A's schools.
        other = api.post("/api/comparisons", headers=b, json={"school_ids": [ids["A"], ids["B"]]})
        assert other.status_code == 404
    finally:
        for school_id in ids.values():
            assert api.delete(f"/api/schools/{school_id}", headers=a).status_code == 204
