from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_api_health_returns_ok():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "OfferCompare API"


def test_root_health_alias_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_cors_allows_local_frontend():
    response = client.get("/api/health", headers={"Origin": "http://localhost:3000"})
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_cors_rejects_unknown_origin():
    response = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers


def test_unknown_route_returns_404_json():
    response = client.get("/api/does-not-exist")
    assert response.status_code == 404
    assert "detail" in response.json()


def test_wildcard_origin_is_never_accepted():
    from app.config import _allowed_origins
    assert _allowed_origins("*") == []
    assert _allowed_origins("https://offercompare.example/, *, http://localhost:3000") == [
        "https://offercompare.example",
        "http://localhost:3000",
    ]
