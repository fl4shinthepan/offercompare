"""
OfferCompare FastAPI application.

Vercel looks for a module-level `app = FastAPI()` in app/main.py, so this
file is both the local entry point (`uvicorn app.main:app --reload`) and
the deployed entry point.

All application routes live under the /api prefix. That keeps the backend
compatible with either Vercel setup: a separate backend project, or a
single deployment where /api/* is routed to Python.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import comparisons, directory, health, me, offers, scenarios, schools

logger = logging.getLogger("offercompare")
settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Python backend for OfferCompare: CRUD, validation and financial calculations.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

# CORS lets the Next.js site (a different origin, e.g. localhost:3000)
# call this API from the browser. Only the listed origins are allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,  # We send a Bearer token header, not cookies.
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Log unexpected errors server-side but never send stack traces to users."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred."})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """
    Return 422 with one readable message per field, e.g.
    {"detail": "Please correct the highlighted fields.",
     "errors": {"name": "School name is required."}}
    The frontend shows each message next to its form field.
    """
    errors: dict[str, str] = {}
    for error in exc.errors():
        location = [str(part) for part in error["loc"] if part not in ("body", "query", "path")]
        field = ".".join(location) or "request"
        message = str(error["msg"]).removeprefix("Value error, ")
        errors.setdefault(field, message)
    return JSONResponse(
        status_code=422,
        content={"detail": "Please correct the highlighted fields.", "errors": errors},
    )


app.include_router(health.router)
app.include_router(me.router)
app.include_router(schools.router)
app.include_router(offers.router)
app.include_router(directory.router)
app.include_router(comparisons.router)
app.include_router(scenarios.router)
