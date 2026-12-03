"""Shared pytest fixtures for the BantayBaha backend.

Every test runs against a throwaway SQLite database created from the same
SQLAlchemy metadata used in production. Tests never touch PostgreSQL or the
developer's local database.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_ROOT.parent
for path in (BACKEND_ROOT, REPO_ROOT):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))


@pytest.fixture()
def app_settings(tmp_path, monkeypatch):
    """Environment with deterministic, test-only secrets and a temp SQLite DB."""
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'bantaybaha_test.db'}")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-jwt-secret-not-for-production")
    monkeypatch.setenv("GATEWAY_API_KEY", "test-only-gateway-key")
    monkeypatch.setenv("ADMIN_USERNAME", "admin")
    monkeypatch.setenv("ADMIN_PASSWORD", "test-admin-password")
    monkeypatch.setenv("OPEN_METEO_ENABLED", "false")
    monkeypatch.setenv("ML_ARTIFACT_PATH", str(tmp_path / "missing_model.pt"))
    monkeypatch.setenv("ML_BENCHMARK_PATH", str(tmp_path / "missing_benchmark.json"))

    from app.config import get_settings

    get_settings.cache_clear()
    settings = get_settings()
    yield settings
    get_settings.cache_clear()


@pytest.fixture()
def app(app_settings):
    from app.main import create_app

    yield create_app(app_settings)


@pytest.fixture()
def client(app):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def db_session(app):
    session_factory = app.state.session_factory
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def admin_token(client, app_settings):
    response = client.post(
        "/api/auth/login",
        json={
            "username": app_settings.admin_username,
            "password": app_settings.admin_password,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture()
def motorist_token(client):
    response = client.post(
        "/api/auth/register",
        json={"username": "motorist_ana", "password": "correct-horse-battery"},
    )
    assert response.status_code == 201, response.text
    login = client.post(
        "/api/auth/login",
        json={"username": "motorist_ana", "password": "correct-horse-battery"},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"]


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
