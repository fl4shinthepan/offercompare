"""
Build the law school directory seed migration from the CSV.

    cd backend
    .venv/bin/python -m scripts.build_directory_seed

Reads  supabase/data/law_school_directory.csv   (human-reviewable source of truth)
Writes supabase/migrations/20261207000002_seed_law_school_directory.sql

The generated SQL uses INSERT ... ON CONFLICT DO UPDATE, so it can be re-run
safely after fixing a row in the CSV.
"""

import csv
import re
import sys
import unicodedata
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CSV_PATH = REPO_ROOT / "supabase" / "data" / "law_school_directory.csv"
SQL_PATH = REPO_ROOT / "supabase" / "migrations" / "20261207000002_seed_law_school_directory.sql"

COLUMNS = [
    "name", "short_name", "university", "city", "region", "country", "website_url",
    "primary_color", "secondary_color", "colors_verified", "aliases", "source_url",
]

US_STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California",
    "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia",
    "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois",
    "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
    "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
    "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York",
    "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon",
    "PA": "Pennsylvania", "PR": "Puerto Rico", "RI": "Rhode Island", "SC": "South Carolina",
    "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont",
    "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}
CA_PROVINCES = {
    "AB": "Alberta", "BC": "British Columbia", "MB": "Manitoba", "NB": "New Brunswick",
    "NL": "Newfoundland and Labrador", "NS": "Nova Scotia", "ON": "Ontario",
    "PE": "Prince Edward Island", "QC": "Quebec", "SK": "Saskatchewan",
}

HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")


def normalize(text: str) -> str:
    """Lower-case and strip accents: 'Université de Montréal' -> 'universite de montreal'."""
    decomposed = unicodedata.normalize("NFKD", text)
    no_accents = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", no_accents.lower()).strip()


def load_rows(path: Path = CSV_PATH) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        missing = set(COLUMNS) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV is missing columns: {sorted(missing)}")
        return [{k: (v or "").strip() for k, v in row.items()} for row in reader]


def validate_rows(rows: list[dict[str, str]]) -> list[str]:
    """Return a list of problems (empty list = data is valid)."""
    problems: list[str] = []
    seen: set[tuple[str, str]] = set()
    for i, row in enumerate(rows, start=2):  # row 1 is the header
        where = f"line {i} ({row.get('name') or '?'})"
        key = (row["name"].lower(), row["country"])
        if key in seen:
            problems.append(f"{where}: duplicate name")
        seen.add(key)
        for required in ("name", "short_name", "city", "region", "country", "primary_color", "secondary_color"):
            if not row[required]:
                problems.append(f"{where}: missing {required}")
        if row["country"] not in ("US", "CA"):
            problems.append(f"{where}: country must be US or CA")
        regions = US_STATES if row["country"] == "US" else CA_PROVINCES
        if row["region"] not in regions:
            problems.append(f"{where}: unknown region {row['region']!r}")
        if not 1 <= len(row["short_name"]) <= 6:
            problems.append(f"{where}: short_name must be 1-6 characters")
        for color in ("primary_color", "secondary_color"):
            if row[color] and not HEX.match(row[color]):
                problems.append(f"{where}: {color} must look like #1A2B3C")
        if row["website_url"] and not row["website_url"].startswith("https://"):
            problems.append(f"{where}: website_url must start with https://")
        if row["colors_verified"] not in ("true", "false"):
            problems.append(f"{where}: colors_verified must be true or false")
    return problems


def search_text(row: dict[str, str]) -> str:
    regions = US_STATES if row["country"] == "US" else CA_PROVINCES
    parts = [
        row["name"], row["short_name"], row["university"], row["city"], row["region"],
        regions.get(row["region"], ""), "Canada" if row["country"] == "CA" else "",
        row["aliases"].replace(";", " "),
    ]
    return normalize(" ".join(p for p in parts if p))


def sql_literal(value: str | None) -> str:
    if value is None or value == "":
        return "null"
    return "'" + value.replace("'", "''") + "'"


def build_sql(rows: list[dict[str, str]]) -> str:
    values = []
    for row in sorted(rows, key=lambda r: (r["country"] != "US", normalize(r["name"]))):
        values.append(
            "  (" + ", ".join([
                sql_literal(row["name"]), sql_literal(row["short_name"]),
                sql_literal(row["university"]), sql_literal(row["city"]),
                sql_literal(row["region"]), sql_literal(row["country"]),
                sql_literal(row["website_url"]), sql_literal(row["primary_color"].upper()),
                sql_literal(row["secondary_color"].upper()), row["colors_verified"],
                sql_literal(search_text(row)), sql_literal(row["source_url"]),
            ]) + ")"
        )
    us = sum(r["country"] == "US" for r in rows)
    ca = len(rows) - us
    return (
        "-- GENERATED FILE — do not edit by hand.\n"
        "-- Source: supabase/data/law_school_directory.csv\n"
        "-- Regenerate: cd backend && .venv/bin/python -m scripts.build_directory_seed\n"
        f"-- Rows: {len(rows)} ({us} U.S. ABA-approved, {ca} Canadian)\n\n"
        "insert into public.law_school_directory\n"
        "  (name, short_name, university, city, region, country, website_url,\n"
        "   primary_color, secondary_color, colors_verified, search_text, source_url)\n"
        "values\n" + ",\n".join(values) + "\n"
        "on conflict (name, country) do update set\n"
        "  short_name = excluded.short_name,\n"
        "  university = excluded.university,\n"
        "  city = excluded.city,\n"
        "  region = excluded.region,\n"
        "  website_url = excluded.website_url,\n"
        "  primary_color = excluded.primary_color,\n"
        "  secondary_color = excluded.secondary_color,\n"
        "  colors_verified = excluded.colors_verified,\n"
        "  search_text = excluded.search_text,\n"
        "  source_url = excluded.source_url;\n"
    )


def main() -> int:
    rows = load_rows()
    problems = validate_rows(rows)
    if problems:
        print("Data problems found:\n  " + "\n  ".join(problems), file=sys.stderr)
        return 1
    SQL_PATH.write_text(build_sql(rows), encoding="utf-8")
    print(f"Wrote {SQL_PATH.relative_to(REPO_ROOT)} with {len(rows)} schools.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
