"""
Tests for token verification and the protected /api/me endpoint.

These tests never contact Supabase. They create their own ES256 key pair,
sign fake tokens with it, and tell the auth module to trust that key.
That lets us test forged, expired and malformed tokens safely.
"""

import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app
from app.security import auth
from app.services.supabase_service import get_user_db

TEST_URL = "https://example-project.supabase.co"
TEST_SETTINGS = Settings(
    app_name="OfferCompare API",
    app_version="test",
    environment="test",
    allowed_origins=["http://localhost:3000"],
    supabase_url=TEST_URL,
    supabase_publishable_key="sb_publishable_test_placeholder",
)

TRUSTED_KEY = ec.generate_private_key(ec.SECP256R1())
ATTACKER_KEY = ec.generate_private_key(ec.SECP256R1())
USER_ID = str(uuid.uuid4())


def make_token(key=TRUSTED_KEY, algorithm="ES256", **overrides) -> str:
    now = int(time.time())
    claims = {
        "sub": USER_ID,
        "email": "student@example.com",
        "role": "authenticated",
        "aud": "authenticated",
        "iss": f"{TEST_URL}/auth/v1",
        "iat": now,
        "exp": now + 3600,
    }
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm=algorithm, headers={"kid": "test-key"})


class FakeResult:
    count = 2


class FakeQuery:
    def select(self, *args, **kwargs):
        return self

    def execute(self):
        return FakeResult()


class FakeDb:
    def table(self, name):
        assert name == "schools"
        return FakeQuery()


@pytest.fixture
def client(monkeypatch):
    # Trust only TRUSTED_KEY's public half, like Supabase's JWKS would.
    monkeypatch.setattr(auth, "_signing_key_for", lambda token, settings: TRUSTED_KEY.public_key())
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    app.dependency_overrides[get_user_db] = lambda: FakeDb()
    yield TestClient(app)
    app.dependency_overrides.clear()


def get_me(client, token=None, scheme="Bearer"):
    headers = {"Authorization": f"{scheme} {token}"} if token else {}
    return client.get("/api/me", headers=headers)


def test_valid_token_returns_user(client):
    response = get_me(client, make_token())
    assert response.status_code == 200
    assert response.json() == {"id": USER_ID, "email": "student@example.com", "school_count": 2}


def test_missing_token_is_rejected(client):
    response = get_me(client)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_non_bearer_scheme_is_rejected(client):
    assert get_me(client, make_token(), scheme="Basic").status_code == 401


def test_garbage_token_is_rejected(client):
    assert get_me(client, "not-a-real-token").status_code == 401


def test_token_signed_by_another_key_is_rejected(client):
    assert get_me(client, make_token(key=ATTACKER_KEY)).status_code == 401


def test_tampered_payload_is_rejected(client):
    header, payload, signature = make_token().split(".")
    other = make_token(sub=str(uuid.uuid4())).split(".")[1]
    assert get_me(client, f"{header}.{other}.{signature}").status_code == 401


def test_expired_token_is_rejected(client):
    past = int(time.time()) - 3600
    response = get_me(client, make_token(iat=past - 3600, exp=past))
    assert response.status_code == 401
    assert "expired" in response.json()["detail"].lower()


def test_wrong_audience_is_rejected(client):
    assert get_me(client, make_token(aud="something-else")).status_code == 401


def test_wrong_issuer_is_rejected(client):
    assert get_me(client, make_token(iss="https://evil.example/auth/v1")).status_code == 401


def test_anon_role_is_rejected(client):
    assert get_me(client, make_token(role="anon")).status_code == 401


def test_token_without_subject_is_rejected(client):
    assert get_me(client, make_token(sub=None)).status_code == 401


def test_hs256_shared_secret_token_is_rejected(client):
    token = make_token(key="a-guessable-shared-secret-of-32-bytes!", algorithm="HS256")
    assert get_me(client, token).status_code == 401


def test_unsigned_none_algorithm_token_is_rejected(client):
    token = jwt.encode(
        {"sub": USER_ID, "aud": "authenticated", "role": "authenticated",
         "iss": f"{TEST_URL}/auth/v1", "exp": int(time.time()) + 3600},
        key=None,
        algorithm="none",
    )
    assert get_me(client, token).status_code == 401


def test_unconfigured_supabase_returns_503(monkeypatch):
    unconfigured = Settings(**{**TEST_SETTINGS.__dict__, "supabase_url": None})
    app.dependency_overrides[get_settings] = lambda: unconfigured
    try:
        response = TestClient(app).get("/api/me", headers={"Authorization": "Bearer x"})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 503


def test_settings_strip_rest_v1_suffix():
    from app.config import _clean_supabase_url

    assert _clean_supabase_url("https://abc.supabase.co/rest/v1/") == "https://abc.supabase.co"
    assert _clean_supabase_url("https://abc.supabase.co") == "https://abc.supabase.co"
