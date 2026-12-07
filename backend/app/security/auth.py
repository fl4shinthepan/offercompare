"""
Authentication: turn an `Authorization: Bearer <token>` header into a
verified user.

How it works
------------
When a user logs in, Supabase Auth gives the browser an *access token*, a
JWT (JSON Web Token). A JWT has three parts: a header, a payload of
"claims" (user id, email, expiry, ...), and a digital signature.

Supabase signs tokens with a PRIVATE key that only Supabase has. It
publishes the matching PUBLIC keys at:

    https://<project>.supabase.co/auth/v1/.well-known/jwks.json

We download those public keys and check the signature ourselves. If
anyone changes even one character of the token (for example, to pretend
to be another user), the signature check fails and we return 401.

We never trust a user id sent by the browser in a body or query string;
the only identity we accept is the `sub` claim of a verified token.
"""

from dataclasses import dataclass
from functools import lru_cache

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings

# Supabase's asymmetric signing algorithms. We refuse anything else
# (in particular "none" and the shared-secret HS256).
ALLOWED_ALGORITHMS = ["ES256", "RS256"]
EXPECTED_AUDIENCE = "authenticated"

# auto_error=False lets us return our own consistent 401 message.
bearer_scheme = HTTPBearer(auto_error=False, description="Supabase access token")


@dataclass(frozen=True)
class CurrentUser:
    """The verified user making this request."""

    id: str
    email: str | None
    access_token: str  # Forwarded to Supabase so Row Level Security applies.


def _unauthorized(detail: str = "Not authenticated.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


@lru_cache
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    # Caches the public keys for 10 minutes (Supabase's own edge cache time),
    # so we don't download them on every request but still notice key rotation.
    return jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=600)


def _signing_key_for(token: str, settings: Settings):
    """Find the public key whose `kid` matches the token header."""
    return _jwks_client(settings.supabase_jwks_url).get_signing_key_from_jwt(token).key


def verify_access_token(token: str, settings: Settings) -> CurrentUser:
    """Verify signature, expiry, audience and issuer; return the user."""
    try:
        key = _signing_key_for(token, settings)
        claims = jwt.decode(
            token,
            key,
            algorithms=ALLOWED_ALGORITHMS,
            audience=EXPECTED_AUDIENCE,
            issuer=settings.supabase_issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
            leeway=10,  # tolerate small clock differences (seconds)
        )
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Your session has expired. Please log in again.")
    except (jwt.PyJWKClientError, jwt.InvalidTokenError):
        raise _unauthorized("Invalid authentication token.")

    if claims.get("role") != "authenticated":
        raise _unauthorized("Invalid authentication token.")

    return CurrentUser(id=claims["sub"], email=claims.get("email"), access_token=token)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> CurrentUser:
    """
    FastAPI dependency. Add `user: CurrentUser = Depends(get_current_user)`
    to any route that must only be used by a logged-in user.
    """
    if not settings.supabase_configured:
        raise HTTPException(status_code=503, detail="Authentication is not configured.")
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized()
    return verify_access_token(credentials.credentials, settings)
