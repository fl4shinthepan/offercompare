"""
Tests for POST /api/comparisons (Phase 6). FakeDb, fictional schools only
(PROJECT_SPEC §14: School A three-year net $150,000, School B $165,000).
"""

import uuid

from tests.test_calculations import add_school, save, school_a, year, ZERO_EXPENSES
from tests.test_schools import client, db, token  # noqa: F401  (pytest fixtures)


def school_b():
    return [
        year(n, **{**ZERO_EXPENSES, "tuition": "50000", "other_expenses": "25000",
                   "scholarship_amount": "20000"})
        for n in (1, 2, 3)
    ]


def compare(client, *ids):
    return client.post("/api/comparisons", json={"school_ids": list(ids)})


def test_demo_a_vs_b_highlights_a(client):
    a = add_school(client, "Sample Law School A")
    save(client, a, school_a())
    b = add_school(client, "Sample Law School B")
    save(client, b, school_b())

    response = compare(client, b, a)
    assert response.status_code == 200, response.text
    body = response.json()
    assert [s["name"] for s in body["schools"]] == ["Sample Law School B", "Sample Law School A"]  # request order
    assert body["lowest_net_cost_school_ids"] == [a]
    assert body["ranking_note"] is None
    school = body["schools"][1]
    assert school["three_year"]["net_cost"]["value"] == "150000.00"
    assert school["three_year"]["expenses"]["value"] == "240000.00"
    assert school["three_year"]["gift_aid"]["value"] == "90000.00"
    assert school["years"][0]["tuition_and_fees"]["value"] == "60000.00"
    assert school["years"][0]["scholarship"] == "30000.00"
    assert body["schools"][0]["three_year"]["net_cost"]["value"] == "165000.00"
    assert "Estimates only" in body["disclaimer"]


def test_ties_highlight_every_lowest_school(client):
    a = add_school(client, "Sample Law School A")
    save(client, a, school_a())
    c = add_school(client, "Sample Law School C")
    save(client, c, school_a())
    assert set(compare(client, a, c).json()["lowest_net_cost_school_ids"]) == {a, c}


def test_no_highlight_when_a_school_has_blank_amounts(client):
    a = add_school(client, "Sample Law School A")
    save(client, a, school_a())
    b = add_school(client, "Sample Law School B")
    save(client, b, [year(n, tuition="10000") for n in (1, 2, 3)])  # looks cheaper, but incomplete
    body = compare(client, a, b).json()
    assert body["lowest_net_cost_school_ids"] == []
    assert "Sample Law School B has blank amounts" in body["ranking_note"]
    assert body["schools"][1]["three_year"]["net_cost"]["complete"] is False


def test_no_highlight_when_a_school_has_no_costs(client):
    a = add_school(client, "Sample Law School A")
    save(client, a, school_a())
    empty = add_school(client, "Sample Law School D")
    body = compare(client, a, empty).json()
    assert body["lowest_net_cost_school_ids"] == []
    assert "Sample Law School D has no costs saved yet" in body["ranking_note"]
    d = body["schools"][1]
    assert d["has_offer"] is False and d["has_costs"] is False
    assert d["years"] is None and d["three_year"] is None


def test_no_highlight_across_currencies(client):
    a = add_school(client, "Sample Law School A")
    save(client, a, school_a())
    ca = add_school(client, "Sample Faculty of Law", country="CA")
    save(client, ca, school_a(tuition="5000"))
    body = compare(client, a, ca).json()
    assert body["lowest_net_cost_school_ids"] == []
    assert "different currencies" in body["ranking_note"]
    assert body["schools"][1]["currency"] == "CAD"


def test_scholarship_details_and_scope_are_included(client):
    a = add_school(client, "Sample Law School A")
    client.put(f"/api/schools/{a}/offer", json={
        "scholarship_type": "Conditional", "scholarship_conditions": "Top 50% of the class.",
        "minimum_renewal_gpa": "3.0", "cost_scope": "tuition_only",
    })
    b = add_school(client, "Sample Law School B")
    school = compare(client, a, b).json()["schools"][0]
    assert school["scholarship_type"] == "Conditional"
    assert school["scholarship_conditions"] == "Top 50% of the class."
    assert school["minimum_renewal_gpa"] == "3.00"
    assert school["cost_scope"] == "tuition_only"
    assert school["has_offer"] is True and school["has_costs"] is False


def test_count_limits_duplicates_and_bad_ids(client):
    ids = [add_school(client, f"Sample Law School {n}") for n in range(5)]
    assert compare(client, ids[0]).status_code == 422  # fewer than 2
    assert compare(client, *ids).status_code == 422  # more than 4
    assert compare(client, *ids[:4]).status_code == 200
    assert compare(client, ids[0], ids[0]).status_code == 422  # duplicate
    assert compare(client, ids[0], "not-a-uuid").status_code == 422
    assert client.post("/api/comparisons", json={"school_ids": ids[:2], "user_id": "x"}).status_code == 422


def test_unknown_or_other_users_school_is_404(client):
    a = add_school(client)
    assert compare(client, a, str(uuid.uuid4())).status_code == 404


def test_requires_sign_in(client):
    del client.headers["Authorization"]
    assert compare(client, str(uuid.uuid4()), str(uuid.uuid4())).status_code == 401
