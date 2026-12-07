"""
Build the published cost-of-attendance seed migration from the CSV.

    cd backend
    .venv/bin/python -m scripts.build_costs_seed

Reads  supabase/data/law_school_costs.csv        (human-reviewed source of truth)
       supabase/data/law_school_directory.csv    (to check every school exists)
Writes supabase/migrations/20261208000002_seed_law_school_costs.sql

The generated SQL deletes all published-cost rows and re-inserts them in
one transaction, so it can be re-run after fixing the CSV (rows removed
from the CSV disappear too). Nothing else references these rows' ids.
"""

import csv
import re
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path

from scripts.build_directory_seed import CSV_PATH as DIRECTORY_CSV
from scripts.build_directory_seed import REPO_ROOT, load_rows, normalize, sql_literal

COSTS_CSV = REPO_ROOT / "supabase" / "data" / "law_school_costs.csv"
SQL_PATH = REPO_ROOT / "supabase" / "migrations" / "20261208000002_seed_law_school_costs.sql"

COLUMNS = [
    "school_name", "country", "tuition_category", "coa_year", "currency",
    "tuition", "mandatory_fees", "housing", "food", "transportation",
    "health_insurance", "other_expenses", "source_url", "notes",
]
AMOUNTS = COLUMNS[5:12]
CATEGORIES = {
    "US": {"all", "resident", "nonresident"},
    "CA": {"domestic", "international", "quebec", "canadian"},
}
CURRENCY = {"US": "USD", "CA": "CAD"}
ALLOWED_YEARS = {"2025-26", "2026-27"}
# Sanity limits for one academic year; anything above is almost certainly a typo.
MAX_TUITION = Decimal("120000")
MAX_LINE = Decimal("60000")


def load_cost_rows(path: Path = COSTS_CSV) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        missing = set(COLUMNS) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV is missing columns: {sorted(missing)}")
        return [{k: (v or "").strip() for k, v in row.items()} for row in reader]


def directory_keys(rows: list[dict[str, str]]) -> set[tuple[str, str]]:
    return {(r["name"], r["country"]) for r in rows}


def _amount(value: str) -> Decimal | None:
    if value == "":
        return None
    try:
        number = Decimal(value)
    except InvalidOperation:
        raise ValueError(f"{value!r} is not a number") from None
    if not number.is_finite() or number < 0:
        raise ValueError(f"{value!r} must be 0 or more")
    if number != number.quantize(Decimal("0.01")):
        raise ValueError(f"{value!r} has more than 2 decimal places")
    return number


def validate_cost_rows(rows: list[dict[str, str]], schools: set[tuple[str, str]]) -> list[str]:
    """Return a list of problems (empty list = data is valid)."""
    problems: list[str] = []
    seen: set[tuple[str, str, str]] = set()
    by_school: dict[tuple[str, str], list[dict[str, str]]] = {}

    for i, row in enumerate(rows, start=2):  # row 1 is the header
        where = f"line {i} ({row.get('school_name') or '?'}, {row.get('tuition_category') or '?'})"
        school = (row["school_name"], row["country"])
        if school not in schools:
            problems.append(f"{where}: school not found in the directory")
        if row["country"] not in CATEGORIES:
            problems.append(f"{where}: country must be US or CA")
            continue
        if row["tuition_category"] not in CATEGORIES[row["country"]]:
            problems.append(f"{where}: tuition_category not allowed for {row['country']}")
        if row["currency"] != CURRENCY[row["country"]]:
            problems.append(f"{where}: currency must be {CURRENCY[row['country']]}")
        if row["coa_year"] not in ALLOWED_YEARS:
            problems.append(f"{where}: coa_year must be one of {sorted(ALLOWED_YEARS)}")
        if not re.match(r"^https?://", row["source_url"]):
            problems.append(f"{where}: source_url is required (http/https)")
        if len(row["notes"]) > 500:
            problems.append(f"{where}: notes longer than 500 characters")
        key = (*school, row["tuition_category"])
        if key in seen:
            problems.append(f"{where}: duplicate tuition_category for this school")
        seen.add(key)

        amounts = {}
        for column in AMOUNTS:
            try:
                amounts[column] = _amount(row[column])
            except ValueError as exc:
                problems.append(f"{where}: {column} {exc}")
        if all(v is None for v in amounts.values()) and len(amounts) == len(AMOUNTS):
            problems.append(f"{where}: at least one amount is required")
        if (amounts.get("tuition") or 0) > MAX_TUITION:
            problems.append(f"{where}: tuition over {MAX_TUITION} looks wrong")
        for column in AMOUNTS[1:]:
            if (amounts.get(column) or 0) > MAX_LINE:
                problems.append(f"{where}: {column} over {MAX_LINE} looks wrong")
        by_school.setdefault(school, []).append(row)

    for (name, country), school_rows in by_school.items():
        categories = {r["tuition_category"] for r in school_rows}
        if "all" in categories and len(categories) > 1:
            problems.append(f"{name}: 'all' can't be combined with other categories")
        if ("resident" in categories) != ("nonresident" in categories):
            problems.append(f"{name}: resident and nonresident rows must come as a pair")
        if len({r["coa_year"] for r in school_rows}) > 1:
            problems.append(f"{name}: all rows must use the same coa_year")
    return problems


def _numeric(value: str) -> str:
    return "null::numeric" if value == "" else f"{sql_literal(value)}::numeric"


def build_sql(rows: list[dict[str, str]]) -> str:
    ordered = sorted(
        rows, key=lambda r: (r["country"] != "US", normalize(r["school_name"]), r["tuition_category"])
    )
    values = [
        "  (" + ", ".join([
            sql_literal(r["school_name"]), sql_literal(r["country"]),
            sql_literal(r["tuition_category"]), sql_literal(r["coa_year"]),
            sql_literal(r["currency"]),
            *(_numeric(r[c]) for c in AMOUNTS),
            sql_literal(r["source_url"]), sql_literal(r["notes"]) + "::text",
        ]) + ")"
        for r in ordered
    ]
    schools = len({(r["school_name"], r["country"]) for r in rows})
    header = (
        "-- GENERATED FILE — do not edit by hand.\n"
        "-- Source: supabase/data/law_school_costs.csv\n"
        "-- Regenerate: cd backend && .venv/bin/python -m scripts.build_costs_seed\n"
        f"-- Rows: {len(rows)} for {schools} schools\n\n"
        "begin;\n\n"
        "-- Replace everything, so rows removed from the CSV disappear as well.\n"
        "delete from public.law_school_costs;\n"
    )
    if not values:
        return header + "\ncommit;\n"
    return (
        header + "\n"
        "insert into public.law_school_costs\n"
        "  (directory_school_id, tuition_category, coa_year, currency, tuition, mandatory_fees,\n"
        "   housing, food, transportation, health_insurance, other_expenses, source_url, notes)\n"
        "select d.id, v.tuition_category, v.coa_year, v.currency, v.tuition, v.mandatory_fees,\n"
        "       v.housing, v.food, v.transportation, v.health_insurance, v.other_expenses,\n"
        "       v.source_url, v.notes\n"
        "from (values\n" + ",\n".join(values) + "\n"
        ") as v (name, country, tuition_category, coa_year, currency, tuition, mandatory_fees,\n"
        "        housing, food, transportation, health_insurance, other_expenses, source_url, notes)\n"
        "join public.law_school_directory d on d.name = v.name and d.country = v.country;\n\n"
        "commit;\n"
    )


def main() -> int:
    rows = load_cost_rows()
    problems = validate_cost_rows(rows, directory_keys(load_rows(DIRECTORY_CSV)))
    if problems:
        print("Data problems found:\n  " + "\n  ".join(problems), file=sys.stderr)
        return 1
    SQL_PATH.write_text(build_sql(rows), encoding="utf-8")
    print(f"Wrote {SQL_PATH.relative_to(REPO_ROOT)} with {len(rows)} rows.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
