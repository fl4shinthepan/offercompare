"""
Tests for the published cost-of-attendance feature:
  * GET /api/schools/{id}/published-costs (FakeDb, fictional data)
  * the CSV validator and SQL generator in scripts/build_costs_seed.py
  * the real data file, when it exists (must validate and match the seed SQL)
"""

import uuid

import pytest

from scripts.build_costs_seed import (
    COSTS_CSV,
    SQL_PATH,
    build_sql,
    directory_keys,
    load_cost_rows,
    validate_cost_rows,
)
from scripts.build_directory_seed import CSV_PATH as DIRECTORY_CSV
from scripts.build_directory_seed import load_rows
from tests.test_schools import client, db, token  # noqa: F401  (pytest fixtures)

DIRECTORY_ID = str(uuid.uuid4())


def cost_row(category, tuition, **extra):
    return {
        "directory_school_id": DIRECTORY_ID, "tuition_category": category,
        "coa_year": "2026-27", "currency": "USD", "tuition": tuition,
        "mandatory_fees": 1500.0, "housing": 14000.0, "food": 5000.0, "transportation": None,
        "health_insurance": 0.0, "other_expenses": 3000.5,
        "source_url": "https://law.example.edu/cost", "notes": "off-campus budget", **extra,
    }


def linked_school(client, db) -> str:
    school_id = client.post("/api/schools", json={"name": "Sample State Law School"}).json()["id"]
    db.tables["schools"][0]["directory_school_id"] = DIRECTORY_ID
    return school_id


# ------------------------------------------------------------ endpoint

def test_published_costs_for_linked_school(client, db):
    school_id = linked_school(client, db)
    db.tables["law_school_costs"] = [cost_row("resident", 30000.0), cost_row("nonresident", 55000.0)]

    response = client.get(f"/api/schools/{school_id}/published-costs")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["coa_year"] == "2026-27" and body["currency"] == "USD"
    # Out-of-state is listed first; labels are human-readable.
    assert [o["label"] for o in body["options"]] == ["Out-of-state", "In-state resident"]
    out_of_state = body["options"][0]
    assert out_of_state["tuition"] == "55000.00"
    assert out_of_state["other_expenses"] == "3000.50"
    assert out_of_state["health_insurance"] == "0.00"  # confirmed $0 stays 0
    assert out_of_state["transportation"] is None  # not published stays unknown
    assert "scholarship_amount" not in out_of_state  # aid is never prefilled


def test_published_costs_null_when_unlinked_or_no_data(client, db):
    manual = client.post("/api/schools", json={"name": "Sample Law School A"}).json()["id"]
    assert client.get(f"/api/schools/{manual}/published-costs").json() is None

    db.tables["schools"][0]["directory_school_id"] = DIRECTORY_ID  # linked, but no cost rows
    assert client.get(f"/api/schools/{manual}/published-costs").json() is None


def test_published_costs_missing_school_is_404_and_needs_sign_in(client):
    missing = str(uuid.uuid4())
    assert client.get(f"/api/schools/{missing}/published-costs").status_code == 404
    del client.headers["Authorization"]
    assert client.get(f"/api/schools/{missing}/published-costs").status_code == 401


# ------------------------------------------------------------ validator

SCHOOLS = {("Sample State Law School", "US"), ("Faculté de droit Exemple", "CA")}


def csv_row(**overrides):
    row = {
        "school_name": "Sample State Law School", "country": "US", "tuition_category": "all",
        "coa_year": "2026-27", "currency": "USD", "tuition": "60000", "mandatory_fees": "",
        "housing": "15000", "food": "5000", "transportation": "", "health_insurance": "",
        "other_expenses": "4000.25", "source_url": "https://law.example.edu/coa", "notes": "",
    }
    return {**row, **overrides}


def test_valid_rows_pass():
    rows = [
        csv_row(tuition_category="resident", tuition="30000"),
        csv_row(tuition_category="nonresident"),
        csv_row(school_name="Faculté de droit Exemple", country="CA", currency="CAD",
                tuition_category="quebec", tuition="4500"),
    ]
    assert validate_cost_rows(rows, SCHOOLS) == []


@pytest.mark.parametrize(
    ("overrides", "problem"),
    [
        ({"school_name": "Unknown Law School"}, "not found in the directory"),
        ({"tuition_category": "domestic"}, "not allowed for US"),
        ({"currency": "CAD"}, "currency must be USD"),
        ({"coa_year": "2019-20"}, "coa_year"),
        ({"source_url": ""}, "source_url is required"),
        ({"tuition": "-5"}, "must be 0 or more"),
        ({"housing": "12.345"}, "2 decimal places"),
        ({"food": "abc"}, "not a number"),
        ({"tuition": "250000"}, "looks wrong"),
        ({"housing": "90000"}, "looks wrong"),
        ({"tuition": "", "housing": "", "food": "", "other_expenses": ""}, "at least one amount"),
    ],
)
def test_bad_rows_are_reported(overrides, problem):
    problems = validate_cost_rows([csv_row(**overrides)], SCHOOLS)
    assert any(problem in p for p in problems), problems


def test_category_combinations_are_checked():
    unpaired = validate_cost_rows([csv_row(tuition_category="resident")], SCHOOLS)
    assert any("pair" in p for p in unpaired)
    mixed = validate_cost_rows(
        [csv_row(), csv_row(tuition_category="resident"), csv_row(tuition_category="nonresident")],
        SCHOOLS,
    )
    assert any("'all' can't be combined" in p for p in mixed)
    duplicate = validate_cost_rows([csv_row(), csv_row()], SCHOOLS)
    assert any("duplicate" in p for p in duplicate)


def test_generated_sql_escapes_and_types_values():
    sql = build_sql([
        csv_row(school_name="O'Brien Law School", notes="tuition includes fees"),
    ])
    assert "delete from public.law_school_costs;" in sql
    assert "'O''Brien Law School'" in sql  # quote doubled, not an injection
    assert "'60000'::numeric" in sql and "null::numeric" in sql
    assert sql.strip().endswith("commit;")


# ------------------------------------------------------------ real data file

@pytest.mark.skipif(not COSTS_CSV.exists(), reason="law_school_costs.csv not created yet")
def test_real_costs_data_is_valid_and_seed_is_current():
    rows = load_cost_rows()
    assert validate_cost_rows(rows, directory_keys(load_rows(DIRECTORY_CSV))) == []
    assert SQL_PATH.read_text(encoding="utf-8") == build_sql(rows), (
        "Seed SQL is out of date: run `python -m scripts.build_costs_seed`."
    )
