import os

import pytest
from fastapi.testclient import TestClient

from backend.app import auth
from backend.app.main import app

P = "/api/v1"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AUTH_DISABLED", "0")
    auth._fails.clear()
    with TestClient(app) as c:
        yield c


def test_every_route_is_protected(client):
    public = {P + "/health", P + "/auth/login", P + "/auth/logout", P + "/auth/config", P + "/auth/google", P + "/auth/demo", P + "/auth/password",
              P + "/public/map"}  # counts per district only, for the login page
    paths = client.get("/openapi.json").json()["paths"]
    checked = 0
    for path, ops in paths.items():
        if path in public:
            continue
        for method in ops:
            assert client.request(method, path.replace("{", "").replace("}", ""), json={}).status_code == 401, path
            checked += 1
    assert checked >= 16
    assert client.get(P + "/health").status_code == 200


def test_login_logout(client):
    assert client.post(P + "/auth/login", json={"password": "wrong"}).status_code == 401
    r = client.post(P + "/auth/login", json={"password": os.environ["ADMIN_PASSWORD"]})
    assert r.status_code == 200 and "httponly" in r.headers["set-cookie"].lower()
    assert client.get(P + "/meta").status_code == 200
    token = client.cookies[auth.COOKIE]
    client.post(P + "/auth/logout")
    assert client.get(P + "/meta", headers={"cookie": f"{auth.COOKIE}={token}"}).status_code == 401


def test_rate_limit_and_missing_password(client, monkeypatch):
    for _ in range(10):
        client.post(P + "/auth/login", json={"password": "x"})
    assert client.post(P + "/auth/login", json={"password": "x"}).status_code == 429
    auth._fails.clear()
    monkeypatch.setenv("ADMIN_PASSWORD", "")
    assert client.post(P + "/auth/login", json={"password": "x"}).status_code == 503


def test_hosted_server_ignores_auth_disabled(monkeypatch):
    monkeypatch.setenv("AUTH_DISABLED", "1")
    monkeypatch.setattr(auth, "HOSTED", True)
    assert not auth.disabled()
