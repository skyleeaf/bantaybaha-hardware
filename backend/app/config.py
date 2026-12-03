"""Application configuration.

Secrets are read from environment variables (or an untracked ``.env``).
The defaults below are deliberately non-production placeholders so a fresh
checkout can boot locally; the API refuses to start with them when
``ENVIRONMENT=production``.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: str = "development"
    api_title: str = "BantayBaha API"

    database_url: str = "sqlite:///./bantaybaha.db"
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"
    )

    jwt_secret_key: str = "CHANGE_ME_GENERATE_RANDOM_32_BYTE_SECRET"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60

    gateway_api_key: str = "CHANGE_ME_RANDOM_GATEWAY_INGEST_KEY"

    admin_username: str = "admin"
    admin_password: str = "CHANGE_ME_LOCAL_ADMIN_PASSWORD"

    open_meteo_enabled: bool = True
    open_meteo_forecast_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_archive_url: str = "https://archive-api.open-meteo.com/v1/archive"
    valenzuela_lat: float = 14.6880
    valenzuela_lon: float = 120.9780
    weather_request_timeout_seconds: float = 4.0

    node_online_window_minutes: int = 15

    ml_artifact_path: str = str(REPO_ROOT / "ml" / "artifacts" / "quantile_gru.pt")
    ml_benchmark_path: str = str(REPO_ROOT / "ml" / "artifacts" / "benchmark.json")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
