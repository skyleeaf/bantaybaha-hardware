"""The five PostgreSQL tables defined in SPECS.md §5.

Deliberately exactly five tables: users, sensor_nodes, water_readings,
forecasts and crowd_reports. No side tables, no ORM-only extras.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

BIGINT_PK = BigInteger().with_variant(Integer, "sqlite")

PASSABILITY_STATUSES = (
    "Passable to Light Vehicles",
    "Trucks Only / Caution",
    "Submerged / Not Passable",
)
VERIFICATION_STATUSES = ("pending", "verified", "rejected")
ROLES = ("motorist", "admin")
HORIZONS = (15, 30, 45, 60)


def utc_now() -> datetime:
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('motorist', 'admin')", name="ck_users_role"),)

    user_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="motorist")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    reports: Mapped[list[CrowdReport]] = relationship(back_populates="user")


class SensorNode(Base):
    __tablename__ = "sensor_nodes"

    node_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    node_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    location_name: Mapped[str] = mapped_column(String(160), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    mount_height_cm: Mapped[float] = mapped_column(Float, nullable=False, default=200.0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    readings: Mapped[list[WaterReading]] = relationship(back_populates="node")
    forecasts: Mapped[list[Forecast]] = relationship(back_populates="node")
    reports: Mapped[list[CrowdReport]] = relationship(back_populates="node")


class WaterReading(Base):
    __tablename__ = "water_readings"
    __table_args__ = (
        CheckConstraint("water_depth_cm >= 0", name="ck_water_readings_depth_nonnegative"),
    )

    reading_id: Mapped[int] = mapped_column(BIGINT_PK, primary_key=True, autoincrement=True)
    node_id: Mapped[int] = mapped_column(
        ForeignKey("sensor_nodes.node_id"), nullable=False, index=True
    )
    water_depth_cm: Mapped[float] = mapped_column(Float, nullable=False)
    rainfall_mm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    passability_status: Mapped[str] = mapped_column(String(48), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )

    node: Mapped[SensorNode] = relationship(back_populates="readings")


class Forecast(Base):
    __tablename__ = "forecasts"
    __table_args__ = (
        CheckConstraint("horizon_min IN (15, 30, 45, 60)", name="ck_forecasts_horizon"),
        CheckConstraint("q10_cm >= 0", name="ck_forecasts_q10_nonnegative"),
        CheckConstraint(
            "q10_cm <= q50_cm AND q50_cm <= q90_cm", name="ck_forecasts_monotonic_quantiles"
        ),
    )

    forecast_id: Mapped[int] = mapped_column(BIGINT_PK, primary_key=True, autoincrement=True)
    node_id: Mapped[int] = mapped_column(
        ForeignKey("sensor_nodes.node_id"), nullable=False, index=True
    )
    horizon_min: Mapped[int] = mapped_column(Integer, nullable=False)
    q10_cm: Mapped[float] = mapped_column(Float, nullable=False)
    q50_cm: Mapped[float] = mapped_column(Float, nullable=False)
    q90_cm: Mapped[float] = mapped_column(Float, nullable=False)
    predicted_status: Mapped[str] = mapped_column(String(48), nullable=False)
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )

    node: Mapped[SensorNode] = relationship(back_populates="forecasts")


class CrowdReport(Base):
    __tablename__ = "crowd_reports"
    __table_args__ = (
        CheckConstraint(
            "verification_status IN ('pending', 'verified', 'rejected')", name="ck_reports_status"
        ),
        UniqueConstraint("node_id", "user_id", "created_at", name="uq_reports_node_user_created"),
    )

    report_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    node_id: Mapped[int] = mapped_column(
        ForeignKey("sensor_nodes.node_id"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id"), nullable=False, index=True)
    reported_status: Mapped[str] = mapped_column(String(48), nullable=False)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )

    node: Mapped[SensorNode] = relationship(back_populates="reports")
    user: Mapped[User] = relationship(back_populates="reports")
