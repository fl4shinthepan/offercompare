"""
Translate database errors into safe HTTP errors.

Postgres reports problems with short codes (e.g. 23514 = a CHECK
constraint failed). We map those to helpful status codes and messages and
never pass raw database details back to the browser.
"""

import logging
from contextlib import contextmanager

from fastapi import HTTPException
from postgrest.exceptions import APIError

logger = logging.getLogger("offercompare")

_POSTGRES_ERRORS = {
    "23505": (409, "That record already exists."),
    "23514": (422, "One of the values is outside the allowed range."),
    "23502": (422, "A required value is missing."),
    "23503": (400, "The related record could not be found."),
    "22P02": (422, "One of the values has an invalid format."),
    "42501": (403, "You don't have permission to do that."),
}


@contextmanager
def database_errors():
    """
    Usage:
        with database_errors():
            db.table("schools").insert(...).execute()
    """
    try:
        yield
    except HTTPException:
        raise
    except APIError as exc:
        status, message = _POSTGRES_ERRORS.get(exc.code or "", (502, "A database error occurred."))
        logger.warning("Database error %s: %s", exc.code, exc.message)
        raise HTTPException(status_code=status, detail=message) from None
    except Exception:
        logger.exception("Unexpected database failure")
        raise HTTPException(status_code=502, detail="Could not reach the database.") from None
