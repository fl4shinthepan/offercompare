"""
Tests for Phase 7 scholarship scenarios (app/services/scenarios.py) and
POST /api/scenarios/calculate. Fictional demo School A (PROJECT_SPEC §14):
tuition 60,000 + other 20,000, scholarship 30,000 → three-year net 150,000.
"""

import uuid
from decimal import Decimal

import pytest

from app.models.offers import CostScope
from app.services.calculations import Amount
from app.services.scenarios import Scenario, apply_scenario, percent_change, run_scenario
from tests.test_calculations import add_school, save, school_a, year
from tests.test_schools import client, db, token  # noqa: F401  (pytest fixtures)

D = Decimal


def nets(result):
    return [y.net_cost.value for y in result.years], result.net_cost.value


# ------------------------------------------------------------ pure functions

def test_scenario_a_original_is_unchanged():
    original, revised, _ = run_scenario(school_a(), CostScope.ALL, Scenario.ORIGINAL)
    assert nets(revised) == nets(original) == ([D("50000.00")] * 3, D("150000.00"))


def test_scenario_b_lost_after_year_1():
    _, revised, years = run_scenario(school_a(), CostScope.ALL, Scenario.LOST_AFTER_YEAR_1)
    assert [y.scholarship_amount for y in years] == [D("30000.00"), D("0.00"), D("0.00")]
    assert nets(revised) == ([D("50000.00"), D("80000.00"), D("80000.00")], D("210000.00"))


def test_scenario_c_reduced_50_percent():
    _, revised, years = run_scenario(school_a(), CostScope.ALL, Scenario.REDUCED_50)
    assert [y.scholarship_amount for y in years] == [D("30000.00"), D("15000.00"), D("15000.00")]
    assert revised.net_cost.value == D("180000.00")


def test_scenario_c_rounds_half_cents_up():
    years = apply_scenario(school_a(scholarship_amount="10000.05"), Scenario.REDUCED_50)
    assert years[1].scholarship_amount == D("5000.03")  # 5000.025 → 5000.03


def test_scenario_d_custom_amounts():
    _, revised, years = run_scenario(
        school_a(), CostScope.ALL, Scenario.CUSTOM, D("40000.00"), D("0.00")
    )
    assert [y.scholarship_amount for y in years] == [D("30000.00"), D("40000.00"), D("0.00")]
    assert revised.net_cost.value == D("170000.00")


def test_custom_needs_both_amounts():
    with pytest.raises(ValueError):
        apply_scenario(school_a(), Scenario.CUSTOM, D("1000"), None)


def test_only_the_scholarship_changes_and_input_is_not_modified():
    years = school_a(additional_grants="5000", personal_contribution="10000")
    revised = apply_scenario(years, Scenario.LOST_AFTER_YEAR_1)
    assert years[1].scholarship_amount == D("30000.00")  # original copy untouched
    for before, after in zip(years, revised, strict=True):
        assert after.additional_grants == before.additional_grants
        assert after.personal_contribution == before.personal_contribution
        assert after.tuition == before.tuition


def test_blank_scholarship_stays_blank_when_halved_but_lost_sets_zero():
    years = [year(n, tuition="10000") for n in (1, 2, 3)]  # scholarship blank
    assert apply_scenario(years, Scenario.REDUCED_50)[1].scholarship_amount is None
    assert apply_scenario(years, Scenario.LOST_AFTER_YEAR_1)[1].scholarship_amount == D("0.00")


def test_percent_change():
    assert percent_change(Amount(D("150000")), Amount(D("210000"))) == D("40.0")
    assert percent_change(Amount(D("150000")), Amount(D("170000"))) == D("13.3")
    assert percent_change(Amount(D("150000")), Amount(D("140000"))) == D("-6.7")
    assert percent_change(Amount(D("0")), Amount(D("1000"))) is None  # not meaningful
    incomplete = Amount(D("150000"), (object(),))
    assert percent_change(incomplete, Amount(D("1"))) is None


def test_full_scholarship_original_zero_net():
    _, revised, _ = run_scenario(
        school_a(scholarship_amount="80000"), CostScope.ALL, Scenario.LOST_AFTER_YEAR_1
    )
    assert revised.net_cost.value == D("160000.00")  # Years 2–3 at full 80,000


# ------------------------------------------------------------ API

def calc(client, **body):
    return client.post("/api/scenarios/calculate", json=body)


def test_endpoint_scenario_b(client, db):
    school_id = add_school(client)
    save(client, school_id, school_a())
    response = calc(client, school_id=school_id, scenario="lost_after_year_1")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["original"]["net_cost"]["value"] == "150000.00"
    assert body["revised"]["net_cost"]["value"] == "210000.00"
    assert body["net_cost_difference"] == {"value": "60000.00", "complete": True, "missing": []}
    assert body["net_cost_percent_change"] == "40.0"
    assert body["label"].startswith("B")
    assert body["years"][1]["original_scholarship"] == "30000.00"
    assert body["years"][1]["revised_scholarship"] == "0.00"
    assert body["years"][1]["revised"]["net_cost"]["value"] == "80000.00"
    assert "not a prediction" in body["hypothetical_note"]

    # The saved offer is never modified.
    saved = client.get(f"/api/schools/{school_id}/costs").json()
    assert [y["scholarship_amount"] for y in saved["years"]] == ["30000.00"] * 3


def test_endpoint_custom_and_cheaper_result(client):
    school_id = add_school(client)
    save(client, school_id, school_a())
    body = calc(client, school_id=school_id, scenario="custom",
                custom_year_2_scholarship="$40,000", custom_year_3_scholarship="35000").json()
    assert body["revised"]["net_cost"]["value"] == "135000.00"
    assert body["net_cost_difference"]["value"] == "-15000.00"
    assert body["net_cost_percent_change"] == "-10.0"


def test_endpoint_validation(client):
    school_id = add_school(client)
    save(client, school_id, school_a())
    assert calc(client, school_id=school_id, scenario="custom").status_code == 422
    assert calc(client, school_id=school_id, scenario="custom",
                custom_year_2_scholarship="-1", custom_year_3_scholarship="0").status_code == 422
    assert calc(client, school_id=school_id, scenario="reduced_50",
                custom_year_2_scholarship="5").status_code == 422
    assert calc(client, school_id=school_id, scenario="lottery").status_code == 422
    assert calc(client, school_id="not-a-uuid", scenario="original").status_code == 422


def test_endpoint_needs_saved_costs_and_ownership(client):
    school_id = add_school(client)
    assert calc(client, school_id=school_id, scenario="original").status_code == 409
    assert calc(client, school_id=str(uuid.uuid4()), scenario="original").status_code == 404
    del client.headers["Authorization"]
    assert calc(client, school_id=school_id, scenario="original").status_code == 401


def test_endpoint_incomplete_inputs_give_no_percent(client):
    school_id = add_school(client)
    save(client, school_id, [year(n, tuition="60000", scholarship_amount="30000") for n in (1, 2, 3)])
    body = calc(client, school_id=school_id, scenario="lost_after_year_1").json()
    assert body["net_cost_difference"]["complete"] is False
    assert body["net_cost_percent_change"] is None


def test_editing_the_offer_recalculates_everywhere(client):
    """PROJECT_SPEC §14: edit an offer → every figure is recalculated from the saved values."""
    a = add_school(client)
    save(client, a, school_a())
    b = add_school(client, "Sample Law School B")
    save(client, b, school_a(scholarship_amount="20000"))
    assert client.get(f"/api/schools/{a}/summary").json()["three_year"]["net_cost"]["value"] == "150000.00"

    save(client, a, school_a(scholarship_amount="10000"))  # the scholarship offer is cut
    assert client.get(f"/api/schools/{a}/summary").json()["three_year"]["net_cost"]["value"] == "210000.00"
    comparison = client.post("/api/comparisons", json={"school_ids": [a, b]}).json()
    assert comparison["lowest_net_cost_school_ids"] == [b]  # B ($180k) is now cheaper
    body = calc(client, school_id=a, scenario="lost_after_year_1").json()
    assert body["original"]["net_cost"]["value"] == "210000.00"
    assert body["revised"]["net_cost"]["value"] == "230000.00"


def test_endpoint_respects_cost_scope_and_currency(client):
    school_id = add_school(client, "Sample Faculty of Law", country="CA")
    save(client, school_id, school_a(), scope="tuition_only")  # other 20,000 not counted
    body = calc(client, school_id=school_id, scenario="lost_after_year_1").json()
    assert body["currency"] == "CAD" and body["cost_scope"] == "tuition_only"
    assert body["original"]["net_cost"]["value"] == "90000.00"  # 3 × (60,000 − 30,000)
    assert body["revised"]["net_cost"]["value"] == "150000.00"
