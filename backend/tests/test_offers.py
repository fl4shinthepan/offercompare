"""
Unit tests for offer and cost entry: money parsing (Decimal, blanks vs
zero, negatives, cents), validation messages, and the GET/PUT endpoints.
Uses the in-memory FakeDb and fictional schools.
"""

import uuid
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.models.offers import (
    CostScope,
    CostsInput,
    OfferInput,
    YearCosts,
    counted_expenses,
    parse_gpa,
    parse_money,
)
from tests.test_schools import client, db, token  # noqa: F401  (pytest fixtures)


def empty_years():
    return [{"academic_year": y} for y in (1, 2, 3)]


def add_school(client, name="Sample Law School A") -> str:
    response = client.post("/api/schools", json={"name": name})
    assert response.status_code == 201, response.text
    return response.json()["id"]


# ------------------------------------------------------------ money parsing

@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("60000", Decimal("60000.00")),
        ("60,000", Decimal("60000.00")),
        ("$1,200.50", Decimal("1200.50")),
        (" 0 ", Decimal("0.00")),
        (0, Decimal("0.00")),
        (75000, Decimal("75000.00")),
        (0.1, Decimal("0.10")),  # no binary float error (would be 0.1000000000000000055...)
        ("9999999999.99", Decimal("9999999999.99")),
    ],
)
def test_parse_money_accepts_common_formats(raw, expected):
    assert parse_money(raw) == expected


@pytest.mark.parametrize("blank", [None, "", "   ", "$"])
def test_blank_money_is_unknown_not_zero(blank):
    assert parse_money(blank) is None


def test_zero_is_kept_distinct_from_blank():
    year = YearCosts(academic_year=1, tuition="0", housing="")
    assert year.tuition == Decimal("0.00")
    assert year.housing is None


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        ("-1", "can't be negative"),
        ("12.345", "2 decimal places"),
        ("abc", "dollar amount"),
        ("NaN", "dollar amount"),
        ("Infinity", "dollar amount"),
        (True, "dollar amount"),
        ("10000000000", "too large"),
    ],
)
def test_parse_money_rejects_invalid(raw, message):
    with pytest.raises(ValueError, match=message):
        parse_money(raw)


def test_gpa_range_and_precision():
    assert parse_gpa("3") == Decimal("3.00")
    assert parse_gpa("4.33") == Decimal("4.33")
    assert parse_gpa("") is None
    for bad in ("4.34", "-0.1", "3.005"):
        with pytest.raises(ValueError):
            parse_gpa(bad)


# ------------------------------------------------------------ offer model

def test_offer_defaults_and_blank_text():
    offer = OfferInput(scholarship_conditions="  ", notes="")
    assert offer.scholarship_type == "Other or Unknown"
    assert offer.scholarship_conditions is None and offer.notes is None


def test_offer_duration_from_select_text():
    assert OfferInput(scholarship_duration_years="2").scholarship_duration_years == 2
    assert OfferInput(scholarship_duration_years="").scholarship_duration_years is None
    for bad in ("4", "0", 2.5, "two"):
        with pytest.raises(ValidationError):
            OfferInput(scholarship_duration_years=bad)


def test_offer_rejects_unknown_type_null_type_and_extra_fields():
    with pytest.raises(ValidationError):
        OfferInput(scholarship_type="Full ride")
    with pytest.raises(ValidationError):
        OfferInput(scholarship_type=None)
    with pytest.raises(ValidationError):
        OfferInput(user_id=str(uuid.uuid4()))  # can't choose the owner


def test_cost_scope_defaults_to_all_and_rejects_unknown_values():
    assert OfferInput().cost_scope == CostScope.ALL
    assert OfferInput(cost_scope="").cost_scope == CostScope.ALL
    assert OfferInput(cost_scope="tuition_only").cost_scope == CostScope.TUITION_ONLY
    with pytest.raises(ValidationError):
        OfferInput(cost_scope="scholarship_only")


def test_counted_expenses_by_scope():
    assert counted_expenses(CostScope.TUITION_ONLY) == ("tuition", "mandatory_fees")
    assert counted_expenses(CostScope.LIVING_ONLY) == (
        "housing", "food", "transportation", "health_insurance", "other_expenses",
    )
    assert len(counted_expenses(CostScope.ALL)) == 7


# ------------------------------------------------------------ costs model

def test_costs_need_exactly_years_1_2_3():
    years = CostsInput(years=[{"academic_year": 3}, {"academic_year": 1}, {"academic_year": 2}])
    assert [y.academic_year for y in years.years] == [1, 2, 3]  # sorted
    for bad in (
        [{"academic_year": 1}, {"academic_year": 1}, {"academic_year": 2}],
        [{"academic_year": 1}, {"academic_year": 2}],
        [{"academic_year": 1}, {"academic_year": 2}, {"academic_year": 4}],
    ):
        with pytest.raises(ValidationError):
            CostsInput(years=bad)


def test_costs_reject_unknown_fields():
    with pytest.raises(ValidationError):
        CostsInput(years=[{"academic_year": 1, "loan_amount": "5"}, {"academic_year": 2}, {"academic_year": 3}])


# ------------------------------------------------------------ endpoints

def test_offer_endpoints_require_sign_in(client):
    school_id = str(uuid.uuid4())
    del client.headers["Authorization"]
    assert client.get(f"/api/schools/{school_id}/offer").status_code == 401
    assert client.put(f"/api/schools/{school_id}/costs", json={"years": empty_years()}).status_code == 401


def test_offer_is_null_until_saved_then_upserted(client, db):
    school_id = add_school(client)
    assert client.get(f"/api/schools/{school_id}/offer").json() is None

    first = client.put(f"/api/schools/{school_id}/offer", json={
        "scholarship_type": "Conditional", "scholarship_conditions": "Stay in the top 50%.",
        "minimum_renewal_gpa": "3.0", "scholarship_duration_years": 3, "deposit_amount": "500",
    })
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["scholarship_type"] == "Conditional"
    assert body["minimum_renewal_gpa"] == "3.00"
    assert body["deposit_amount"] == "500.00"  # money is returned as an exact string

    # Saving again updates the same offer instead of creating a second one.
    second = client.put(f"/api/schools/{school_id}/offer", json={"scholarship_type": "Guaranteed"})
    assert second.status_code == 200
    assert second.json()["id"] == body["id"]
    assert second.json()["deposit_amount"] is None  # PUT replaces the whole offer
    assert len(db.tables["offers"]) == 1
    assert client.get(f"/api/schools/{school_id}/offer").json()["scholarship_type"] == "Guaranteed"
    assert body["cost_scope"] == "all"  # default


def test_cost_scope_is_saved_and_returned(client):
    school_id = add_school(client)
    saved = client.put(f"/api/schools/{school_id}/offer", json={"cost_scope": "living_only"})
    assert saved.status_code == 200, saved.text
    assert client.get(f"/api/schools/{school_id}/offer").json()["cost_scope"] == "living_only"
    bad = client.put(f"/api/schools/{school_id}/offer", json={"cost_scope": "nothing"})
    assert bad.status_code == 422


def test_costs_require_an_offer_first(client):
    school_id = add_school(client)
    empty = client.get(f"/api/schools/{school_id}/costs").json()
    assert empty["saved"] is False
    assert [y["academic_year"] for y in empty["years"]] == [1, 2, 3]
    assert all(y["tuition"] is None for y in empty["years"])

    response = client.put(f"/api/schools/{school_id}/costs", json={"years": empty_years()})
    assert response.status_code == 409
    assert response.json()["detail"] == "Save the scholarship details first."


def test_costs_save_keeps_zero_and_blank_apart(client, db):
    school_id = add_school(client)
    client.put(f"/api/schools/{school_id}/offer", json={"scholarship_type": "Guaranteed"})

    years = [
        {"academic_year": 1, "tuition": "60,000", "scholarship_amount": "30000", "food": "0"},
        {"academic_year": 2, "tuition": "60000", "scholarship_amount": "30000"},
        {"academic_year": 3, "tuition": "60000.50", "scholarship_amount": ""},
    ]
    saved = client.put(f"/api/schools/{school_id}/costs", json={"years": years})
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert body["saved"] is True
    y1, y2, y3 = body["years"]
    assert y1["tuition"] == "60000.00" and y1["food"] == "0.00" and y1["housing"] is None
    assert y3["tuition"] == "60000.50" and y3["scholarship_amount"] is None

    # Saving again updates the three rows; it never adds duplicates.
    years[0]["tuition"] = "61000"
    again = client.put(f"/api/schools/{school_id}/costs", json={"years": years}).json()
    assert again["years"][0]["tuition"] == "61000.00"
    assert len(db.tables["annual_costs"]) == 3
    assert client.get(f"/api/schools/{school_id}/costs").json()["years"][0]["tuition"] == "61000.00"


def test_cost_validation_errors_point_at_the_field(client):
    school_id = add_school(client)
    client.put(f"/api/schools/{school_id}/offer", json={})
    years = empty_years()
    years[1]["housing"] = "-50"
    years[2]["tuition"] = "12.345"
    response = client.put(f"/api/schools/{school_id}/costs", json={"years": years})
    assert response.status_code == 422
    errors = response.json()["errors"]
    assert errors["years.1.housing"] == "Amounts can't be negative."
    assert errors["years.2.tuition"] == "Use at most 2 decimal places (cents)."


def test_offer_validation_errors_are_readable(client):
    school_id = add_school(client)
    response = client.put(f"/api/schools/{school_id}/offer", json={
        "minimum_renewal_gpa": "5", "deposit_amount": "-1",
    })
    assert response.status_code == 422
    errors = response.json()["errors"]
    assert errors["minimum_renewal_gpa"] == "GPA must be between 0.00 and 4.33."
    assert errors["deposit_amount"] == "Amounts can't be negative."


def test_missing_or_malformed_school_returns_404_or_422(client):
    missing = str(uuid.uuid4())
    assert client.get(f"/api/schools/{missing}/offer").status_code == 404
    assert client.put(f"/api/schools/{missing}/offer", json={}).status_code == 404
    assert client.get(f"/api/schools/{missing}/costs").status_code == 404
    assert client.put(f"/api/schools/{missing}/costs", json={"years": empty_years()}).status_code == 404
    assert client.get("/api/schools/not-a-uuid/offer").status_code == 422


def test_offer_shows_up_in_dashboard_counts(client):
    a, b = add_school(client, "Sample Law School A"), add_school(client, "Sample Law School B")
    client.put(f"/api/schools/{a}/offer", json={"scholarship_type": "Conditional"})
    client.put(f"/api/schools/{b}/offer", json={"scholarship_type": "Guaranteed"})
    summary = client.get("/api/dashboard").json()
    assert summary["total_offers"] == 2
    assert summary["conditional_scholarships"] == 1


def test_offer_database_errors_are_not_leaked(client, db):
    school_id = add_school(client)
    db.fail_with = {"code": "XX000", "message": "secret internal detail"}
    response = client.put(f"/api/schools/{school_id}/offer", json={})
    assert response.status_code == 502
    assert "secret" not in response.text
