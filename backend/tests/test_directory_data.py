"""
Checks on the real directory data in supabase/data/law_school_directory.csv
(no network). The seed migration must also be up to date with the CSV.
"""

import pytest

from scripts.build_directory_seed import CSV_PATH, SQL_PATH, build_sql, load_rows, validate_rows

pytestmark = pytest.mark.skipif(not CSV_PATH.exists(), reason="directory CSV not generated yet")


@pytest.fixture(scope="module")
def rows():
    return load_rows()


def test_csv_has_no_problems(rows):
    assert validate_rows(rows) == []


def test_csv_covers_us_and_canada(rows):
    us = sum(r["country"] == "US" for r in rows)
    ca = sum(r["country"] == "CA" for r in rows)
    assert us >= 190, us
    assert ca >= 20, ca


def test_every_school_has_a_website(rows):
    assert [r["name"] for r in rows if not r["website_url"]] == []


def test_seed_migration_matches_csv(rows):
    assert SQL_PATH.exists(), "Run: python -m scripts.build_directory_seed"
    assert SQL_PATH.read_text(encoding="utf-8") == build_sql(rows), (
        "Seed SQL is out of date. Run: python -m scripts.build_directory_seed"
    )
