"""Pydantic request/response models for the public API."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

from .models import PASSABILITY_STATUSES


def _utc_iso(value: datetime) -> str:
    """Serialize SQLite's naive datetimes as explicit UTC ISO-8601."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


UTCDatetime = Annotated[
    datetime,
    PlainSerializer(_utc_iso, return_type=str, when_used="json"),
]


class NodeStatusOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    node_id: int
    node_code: str
    location_name: str
    latitude: float
    longitude: float
    mount_height_cm: float
    is_active: bool
    latest_depth_cm: float | None = None
    rainfall_mm: float | None = None
    passability_status: str | None = None
    last_seen: UTCDatetime | None = None
    is_online: bool = False


class ReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    reading_id: int
    node_id: int
    water_depth_cm: float
    rainfall_mm: float
    passability_status: str
    recorded_at: UTCDatetime


class ForecastOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    forecast_id: int
    node_id: int
    horizon_min: int
    q10_cm: float
    q50_cm: float
    q90_cm: float
    predicted_status: str
    issued_at: UTCDatetime


class TelemetryIn(BaseModel):
    node_code: str = Field(min_length=1, max_length=64)
    water_depth_cm: float = Field(ge=0, le=1000)
    air_gap_cm: float | None = Field(default=None, ge=0)
    rssi: int | None = None
    battery_v: float | None = Field(default=None, ge=0, le=10)
    recorded_at: datetime | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    username: str
    role: str
    created_at: UTCDatetime


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    username: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ReportIn(BaseModel):
    node_id: int
    reported_status: str
    remarks: str | None = Field(default=None, max_length=500)


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    report_id: int
    node_id: int
    user_id: int
    reported_status: str
    remarks: str | None
    verification_status: str
    created_at: UTCDatetime


class VerifyIn(BaseModel):
    verification_status: str


VALID_REPORT_STATUSES = set(PASSABILITY_STATUSES)
