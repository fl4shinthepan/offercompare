"""
Tests for Phase 5 calculations (app/services/calculations.py), the
GET /api/schools/{id}/summary endpoint and the dashboard's lowest net cost.
All schools and amounts are fictional (PROJECT_SPEC §14 demo scenario).
"""

import uuid
from decimal import Decimal

import pytest

from app.models.offers import CostScope, YearCosts
from app.services.calculations import (
    Amount,
    MissingValue,
    calculate_annual_expenses,
    calculate_annual_funding_gap,
    calculate_annual_net_cost,
    calculate_gift_aid,
    calculate_three_year_totals,
)
from tests.test_schools import client, db, token  # noqa: F401  (pytest fixtures)

D = Decimal
ZERO_EXPENSES = {
    "mandatory_fees": "0", "housing": "0", "food": "0", "transportation": "0",
    "health_insurance": "0", "additional_grants": "0", "personal_contribution": "0",
}


def year(n: int, **amounts) -> YearCosts:
    return YearCosts(academic_year=n, **amounts)


def school_a(**extra):
    """Demo School A: tuition 60,000 + other 20,000, scholarship 30,000 every year."""
    return [
        year(n, **{**ZERO_EXPENSES, "tuition": "60000", "other_expenses": "20000",
                   "scholarship_amount": "30000", **extra})
        for n in (1, 2, 3)
    ]


# ------------------------------------------------------------ demo scenario

def test_demo_school_a():
    result = calculate_three_year_totals(school_a())
    y1 = result.years[0]
    assert y1.expenses == Amount(D("80000.00"))
    assert y1.gift_aid == Amount(D("30000.00"))
    assert y1.net_cost == Amount(D("50000.00"))
    assert result.expenses.value == D("240000.00")
    assert result.net_cost.value == D("150000.00")
    assert result.net_cost.complete


def test_demo_school_b():
    years = [
        year(n, **{**ZERO_EXPENSES, "tuition": "50000", "other_expenses": "25000",
                   "scholarship_amount": "20000"})
        for n in (1, 2, 3)
    ]
    assert calculate_three_year_totals(years).net_cost == Amount(D("165000.00"))


# ------------------------------------------------------------ each formula

def test_gift_aid_adds_scholarship_and_grants():
    assert calculate_gift_aid(year(1, scholarship_amount="10000.50", additional_grants="2500.25")) == Amount(
        D("12500.75")
    )


def test_zero_scholarship_means_net_equals_expenses():
    result = calculate_three_year_totals(school_a(scholarship_amount="0"))
    assert result.net_cost == Amount(D("240000.00"))


def test_full_tuition_scholarship_leaves_only_other_costs():
    result = calculate_three_year_totals(school_a(scholarship_amount="60000"))
    assert result.years[0].net_cost.value == D("20000.00")


def test_net_cost_never_negative():
    expenses, aid = Amount(D("50000")), Amount(D("70000"))
    assert calculate_annual_net_cost(expenses, aid).value == D("0.00")


def test_funding_gap_subtracts_contribution_and_never_goes_negative():
    net = Amount(D("50000.00"))
    assert calculate_annual_funding_gap(net, year(1, personal_contribution="15000")).value == D("35000.00")
    assert calculate_annual_funding_gap(net, year(1, personal_contribution="90000")).value == D("0.00")


def test_three_year_net_is_sum_of_yearly_nets_not_net_of_sums():
    # Year 1 aid bigger than Year 1 costs must not offset Years 2–3.
    years = [
        year(1, **{**ZERO_EXPENSES, "tuition": "10000", "other_expenses": "0", "scholarship_amount": "40000"}),
        year(2, **{**ZERO_EXPENSES, "tuition": "10000", "other_expenses": "0", "scholarship_amount": "0"}),
        year(3, **{**ZERO_EXPENSES, "tuition": "10000", "other_expenses": "0", "scholarship_amount": "0"}),
    ]
    assert calculate_three_year_totals(years).net_cost.value == D("20000.00")


def test_decimal_precision_is_exact():
    # 0.10 + 0.20 is exactly 0.30 with Decimal (float would give 0.30000000000000004).
    y = year(1, tuition="0.10", mandatory_fees="0.20", housing="0", food="0", transportation="0",
             health_insurance="0", other_expenses="0")
    assert calculate_annual_expenses(y).value == D("0.30")
    years = [year(n, **{**ZERO_EXPENSES, "tuition": "33333.33", "other_expenses": "0.01",
                        "scholarship_amount": "0"}) for n in (1, 2, 3)]
    assert calculate_three_year_totals(years).expenses.value == D("100000.02")


# ------------------------------------------------------------ missing values

def test_blank_amounts_are_reported_not_treated_as_zero():
    y = year(2, tuition="60000", scholarship_amount="30000")  # everything else blank
    expenses = calculate_annual_expenses(y)
    assert expenses.value == D("60000.00")  # sum of what was entered
    assert not expenses.complete
    assert MissingValue(2, "housing") in expenses.missing
    gift = calculate_gift_aid(y)
    assert gift.missing == (MissingValue(2, "additional_grants"),)
    net = calculate_annual_net_cost(expenses, gift)
    assert set(net.missing) == set(expenses.missing) | set(gift.missing)


def test_confirmed_zero_is_complete():
    assert calculate_three_year_totals(school_a()).funding_gap.complete


def test_missing_contribution_only_affects_funding_gap():
    result = calculate_three_year_totals(school_a(personal_contribution=None))
    assert result.net_cost.complete
    assert not result.funding_gap.complete
    assert result.funding_gap.missing[0] == MissingValue(1, "personal_contribution")


# ------------------------------------------------------------ cost scope

def test_tuition_only_scope_ignores_living_costs_even_when_blank():
    y = year(1, tuition="40000", mandatory_fees="1000")  # living costs blank
    expenses = calculate_annual_expenses(y, CostScope.TUITION_ONLY)
    assert expenses == Amount(D("41000.00"))  # complete: blanks are excluded lines


def test_living_only_scope_ignores_tuition_and_fees():
    y = year(1, tuition="60000", mandatory_fees="1000", housing="15000", food="5000",
             transportation="1000", health_insurance="0", other_expenses="4000")
    assert calculate_annual_expenses(y, CostScope.LIVING_ONLY) == Amount(D("25000.00"))


# ------------------------------------------------------------ invalid input

@pytest.mark.parametrize("bad", [Decimal("-1"), 1.5, Decimal("NaN"), "100", True])
def test_invalid_amounts_are_rejected(bad):
    with pytest.raises(ValueError):
        calculate_annual_expenses({"academic_year": 1, "tuition": bad})


def test_needs_exactly_three_years():
    with pytest.raises(ValueError):
        calculate_three_year_totals(school_a()[:2])
    with pytest.raises(ValueError):
        calculate_three_year_totals([year(1), year(1), year(2)])


# ------------------------------------------------------------ API

def add_school(client, name="Sample Law School A", country=None) -> str:
    body = {"name": name} | ({"country": country} if country else {})
    response = client.post("/api/schools", json=body)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def save(client, school_id, years, scope="all"):
    assert client.put(f"/api/schools/{school_id}/offer", json={"cost_scope": scope}).status_code == 200
    payload = [{"academic_year": y.academic_year, **y.model_dump(mode="json", exclude={"academic_year"})}
               for y in years]
    assert client.put(f"/api/schools/{school_id}/costs", json={"years": payload}).status_code == 200


def test_summary_endpoint_demo_school_a(client):
    school_id = add_school(client)
    save(client, school_id, school_a())
    body = client.get(f"/api/schools/{school_id}/summary").json()
    assert body["has_costs"] is True and body["currency"] == "USD"
    assert body["three_year"]["net_cost"] == {"value": "150000.00", "complete": True, "missing": []}
    assert body["years"][0]["expenses"]["value"] == "80000.00"
    assert "Estimates only" in body["disclaimer"]


def test_summary_before_costs_are_saved(client):
    school_id = add_school(client)
    body = client.get(f"/api/schools/{school_id}/summary").json()
    assert body["has_costs"] is False and body["years"] is None and body["three_year"] is None


def test_summary_reports_missing_values_and_scope(client):
    school_id = add_school(client)
    save(client, school_id, [year(n, tuition="40000", mandatory_fees="1000", scholarship_amount="0")
                             for n in (1, 2, 3)], scope="tuition_only")
    body = client.get(f"/api/schools/{school_id}/summary").json()
    assert body["cost_scope"] == "tuition_only"
    assert body["three_year"]["expenses"] == {"value": "123000.00", "complete": True, "missing": []}
    net = body["three_year"]["net_cost"]
    assert net["complete"] is False
    assert {"academic_year": 1, "field": "additional_grants"} in net["missing"]


def test_summary_is_owner_only_and_validates_ids(client):
    assert client.get(f"/api/schools/{uuid.uuid4()}/summary").status_code == 404
    assert client.get("/api/schools/not-a-uuid/summary").status_code == 422
    del client.headers["Authorization"]
    assert client.get(f"/api/schools/{uuid.uuid4()}/summary").status_code == 401


def test_canadian_school_summary_is_in_cad(client):
    school_id = add_school(client, "Sample Faculty of Law", country="CA")
    assert client.get(f"/api/schools/{school_id}/summary").json()["currency"] == "CAD"


def test_dashboard_lowest_net_cost_skips_incomplete_and_cad(client):
    a = add_school(client, "Sample Law School A")
    save(client, a, school_a())  # complete, 150,000
    b = add_school(client, "Sample Law School B")
    save(client, b, [year(n, tuition="10000") for n in (1, 2, 3)])  # cheaper but incomplete
    c = add_school(client, "Sample Faculty of Law", country="CA")
    save(client, c, school_a(tuition="1000"))  # cheapest, but CAD
    body = client.get("/api/dashboard").json()
    assert body["lowest_three_year_net_cost"] == "150000.00"
    assert body["lowest_net_cost_school_name"] == "Sample Law School A"
    assert body["lowest_net_cost_school_id"] == a
