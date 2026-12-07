"""
Unit tests for the law school directory: search, lookup, linking a user's
school to a directory entry, and the seed-data checks. Uses FakeDb with
fictional directory rows (the real data is tested in test_directory_data.py).
"""

import uuid

import pytest

from app.services.directory_service import normalize_query
from scripts.build_directory_seed import build_sql, normalize, search_text, validate_rows
from tests.test_schools import client, db, token  # noqa: F401  (pytest fixtures)

D1, D2, D3 = (str(uuid.uuid4()) for _ in range(3))


def directory_row(id_, name, short, city, region, country, search):
    return {
        "id": id_, "name": name, "short_name": short, "university": None, "city": city,
        "region": region, "country": country, "website_url": "https://law.example.edu",
        "primary_color": "#123456", "secondary_color": "#FFFFFF", "colors_verified": True,
        "search_text": search,
    }


@pytest.fixture
def seeded(db):  # noqa: F811
    db.tables["law_school_directory"] = [
        directory_row(D1, "Lakeview School of Law", "LSL", "Austin", "TX", "US",
                      "lakeview school of law lsl austin tx texas"),
        directory_row(D2, "Pinecrest Law School", "PLS", "Dallas", "TX", "US",
                      "pinecrest law school pls dallas tx texas"),
        directory_row(D3, "Faculté de droit Riverside", "FDR", "Montréal", "QC", "CA",
                      "faculte de droit riverside fdr montreal qc quebec canada"),
    ]
    return db


def auth_headers():
    return {"Authorization": f"Bearer {token()}"}


# ---------- search ----------------------------------------------------------

def test_directory_requires_sign_in(client):  # noqa: F811
    del client.headers["Authorization"]
    assert client.get("/api/directory").status_code == 401


def test_search_matches_every_word(client, seeded):  # noqa: F811
    r = client.get("/api/directory", params={"q": "texas austin"}, headers=auth_headers())
    assert r.status_code == 200
    assert [s["name"] for s in r.json()] == ["Lakeview School of Law"]


def test_search_ignores_accents_and_case(client, seeded):  # noqa: F811
    r = client.get("/api/directory", params={"q": "MONTRÉAL"}, headers=auth_headers())
    assert [s["short_name"] for s in r.json()] == ["FDR"]


def test_search_filters_by_country(client, seeded):  # noqa: F811
    r = client.get("/api/directory", params={"country": "CA"}, headers=auth_headers())
    assert [s["country"] for s in r.json()] == ["CA"]
    bad = client.get("/api/directory", params={"country": "MX"}, headers=auth_headers())
    assert bad.status_code == 422


def test_empty_search_returns_sorted_list(client, seeded):  # noqa: F811
    r = client.get("/api/directory", headers=auth_headers())
    names = [s["name"] for s in r.json()]
    assert names == sorted(names) and len(names) == 3


def test_search_does_not_expose_internal_columns(client, seeded):  # noqa: F811
    r = client.get("/api/directory", params={"q": "lakeview"}, headers=auth_headers())
    assert "search_text" not in r.json()[0]


def test_query_normalization_strips_wildcards():
    assert normalize_query("Université  Laval!") == ["universite", "laval"]
    assert normalize_query("100% _law_") == ["100", "law"]
    assert normalize_query("a b c d e f g h") == ["a", "b", "c", "d", "e", "f"]


def test_get_one_and_not_found(client, seeded):  # noqa: F811
    assert client.get(f"/api/directory/{D2}", headers=auth_headers()).json()["name"] == "Pinecrest Law School"
    missing = client.get(f"/api/directory/{uuid.uuid4()}", headers=auth_headers())
    assert missing.status_code == 404


# ---------- linking a user's school -------------------------------------------

def test_create_school_linked_to_directory(client, seeded):  # noqa: F811
    r = client.post(
        "/api/schools",
        json={"name": "Lakeview School of Law", "city": "Austin", "state": "TX",
              "country": "US", "directory_school_id": D1},
        headers=auth_headers(),
    )
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["directory_school_id"] == D1 and body["country"] == "US"


def test_unknown_directory_id_is_rejected(client, seeded):  # noqa: F811
    r = client.post(
        "/api/schools",
        json={"name": "Somewhere Law", "directory_school_id": str(uuid.uuid4())},
        headers=auth_headers(),
    )
    assert r.status_code == 422
    assert "directory_school_id" in r.json()["errors"]
    assert seeded.tables.get("schools", []) == []


def test_bad_country_is_rejected(client, seeded):  # noqa: F811
    r = client.post("/api/schools", json={"name": "X Law", "country": "Canada"}, headers=auth_headers())
    assert r.status_code == 422 and "country" in r.json()["errors"]


def test_unlink_with_null(client, seeded):  # noqa: F811
    created = client.post(
        "/api/schools", json={"name": "Pinecrest Law School", "directory_school_id": D2},
        headers=auth_headers(),
    ).json()
    r = client.patch(f"/api/schools/{created['id']}", json={"directory_school_id": None},
                     headers=auth_headers())
    assert r.status_code == 200 and r.json()["directory_school_id"] is None


# ---------- seed script --------------------------------------------------------

def csv_row(**overrides):
    row = {
        "name": "Lakeview School of Law", "short_name": "LSL", "university": "Lakeview University",
        "city": "Austin", "region": "TX", "country": "US", "website_url": "https://law.example.edu",
        "primary_color": "#123456", "secondary_color": "#ffffff", "colors_verified": "true",
        "aliases": "Lakeview Law", "source_url": "https://example.edu/brand",
    }
    return {**row, **overrides}


def test_seed_validation_accepts_good_row():
    assert validate_rows([csv_row()]) == []


@pytest.mark.parametrize(
    "overrides, problem",
    [
        ({"primary_color": "navy"}, "primary_color"),
        ({"short_name": "TOOLONG"}, "short_name"),
        ({"region": "ZZ"}, "region"),
        ({"website_url": "http://law.example.edu"}, "https"),
        ({"country": "MX"}, "country"),
        ({"city": ""}, "missing city"),
    ],
)
def test_seed_validation_rejects_bad_rows(overrides, problem):
    problems = validate_rows([csv_row(**overrides)])
    assert any(problem in p for p in problems), problems


def test_seed_validation_rejects_duplicates():
    assert any("duplicate" in p for p in validate_rows([csv_row(), csv_row()]))


def test_search_text_is_accent_free_and_includes_region_name():
    text = search_text(csv_row(name="Faculté de droit", city="Montréal", region="QC", country="CA", aliases=""))
    assert "faculte de droit" in text and "montreal" in text and "quebec" in text and "canada" in text
    assert normalize("  École   Supérieure ") == "ecole superieure"


def test_build_sql_escapes_quotes():
    sql = build_sql([csv_row(name="St. Mary's School of Law")])
    assert "'St. Mary''s School of Law'" in sql
    assert "on conflict (name, country) do update" in sql
    assert "'#FFFFFF'" in sql  # colors upper-cased
