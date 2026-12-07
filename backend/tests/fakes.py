"""
A tiny in-memory stand-in for the Supabase client, used by unit tests.

It supports only the query-builder calls our services use:
    db.table(name).select(...).eq(col, val).order(col, desc=...).execute()
    db.table(name).insert(dict).execute()
    db.table(name).update(dict).eq(col, val).execute()
    db.table(name).delete().eq(col, val).execute()
    db.table(name).select(...).ilike(col, "%word%").limit(n).execute()
    db.table(name).upsert(dict_or_list, on_conflict="col1,col2").execute()

Row Level Security is NOT simulated here (that's covered by the live
integration tests against real Supabase).
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from postgrest.exceptions import APIError


@dataclass
class Result:
    data: list[dict[str, Any]]
    count: int | None = None


class Query:
    def __init__(self, db: "FakeDb", table: str):
        self.db, self.table = db, table
        self.op = "select"
        self.payload: dict | None = None
        self.filters: list[tuple[str, Any]] = []
        self.order_by: tuple[str, bool] | None = None
        self.patterns: list[tuple[str, str]] = []
        self.max_rows: int | None = None

    def select(self, *_args, **_kwargs):
        self.op = "select"
        return self

    def insert(self, payload: dict):
        self.op, self.payload = "insert", payload
        return self

    def upsert(self, payload: dict | list[dict], *, on_conflict: str = "", **_kwargs):
        self.op, self.payload = "upsert", payload
        self.conflict_columns = [c.strip() for c in on_conflict.split(",") if c.strip()]
        return self

    def update(self, payload: dict):
        self.op, self.payload = "update", payload
        return self

    def delete(self):
        self.op = "delete"
        return self

    def eq(self, column: str, value: Any):
        self.filters.append((column, value))
        return self

    def ilike(self, column: str, pattern: str):
        self.patterns.append((column, pattern))
        return self

    def limit(self, count: int):
        self.max_rows = count
        return self

    def order(self, column: str, *, desc: bool = False):
        self.order_by = (column, desc)
        return self

    def _matches(self, row: dict) -> bool:
        if not all(str(row.get(c)) == str(v) for c, v in self.filters):
            return False
        # Only the "%word%" (contains) form of ILIKE is supported.
        return all(p.strip("%").lower() in str(row.get(c, "")).lower() for c, p in self.patterns)

    def execute(self) -> Result:
        if self.db.fail_with:
            raise APIError(self.db.fail_with)
        rows = self.db.tables.setdefault(self.table, [])
        now = datetime.now(timezone.utc).isoformat()

        if self.op == "insert":
            row = {
                "id": str(uuid.uuid4()),
                "city": None, "state": None, "website_url": None,
                "offer_received_date": None, "deposit_deadline": None, "notes": None,
                "directory_school_id": None, "country": None,
                **self.payload,
                "created_at": now, "updated_at": now,
            }
            rows.append(row)
            return Result([dict(row)])

        if self.op == "upsert":
            payloads = self.payload if isinstance(self.payload, list) else [self.payload]
            saved = []
            for item in payloads:
                existing = next(
                    (r for r in rows if all(str(r.get(c)) == str(item[c]) for c in self.conflict_columns)),
                    None,
                )
                if existing:
                    existing.update(item, updated_at=now)
                else:
                    existing = {"id": str(uuid.uuid4()), **item, "created_at": now, "updated_at": now}
                    rows.append(existing)
                saved.append(dict(existing))
            return Result(saved)

        matched = [r for r in rows if self._matches(r)]
        if self.op == "update":
            for r in matched:
                r.update(self.payload, updated_at=now)
            return Result([dict(r) for r in matched])
        if self.op == "delete":
            self.db.tables[self.table] = [r for r in rows if not self._matches(r)]
            return Result([dict(r) for r in matched])

        if self.order_by:
            column, desc = self.order_by
            matched = sorted(matched, key=lambda r: r[column], reverse=desc)
        if self.max_rows is not None:
            matched = matched[: self.max_rows]
        return Result([dict(r) for r in matched], count=len(matched))


class FakeDb:
    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.fail_with: dict | None = None  # set to simulate a database error

    def table(self, name: str) -> Query:
        return Query(self, name)
