"""Initial five-table BantayBaha schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-04
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

BIGINT_PK = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("user_id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("role IN ('motorist', 'admin')", name="ck_users_role"),
        sa.UniqueConstraint("username", name="uq_users_username"),
    )
    op.create_index("ix_users_username", "users", ["username"], unique=True)

    op.create_table(
        "sensor_nodes",
        sa.Column("node_id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("node_code", sa.String(length=64), nullable=False),
        sa.Column("location_name", sa.String(length=160), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("mount_height_cm", sa.Float(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.UniqueConstraint("node_code", name="uq_sensor_nodes_node_code"),
    )
    op.create_index("ix_sensor_nodes_node_code", "sensor_nodes", ["node_code"], unique=True)

    op.create_table(
        "water_readings",
        sa.Column("reading_id", BIGINT_PK, primary_key=True, autoincrement=True),
        sa.Column("node_id", sa.Integer(), sa.ForeignKey("sensor_nodes.node_id"), nullable=False),
        sa.Column("water_depth_cm", sa.Float(), nullable=False),
        sa.Column("rainfall_mm", sa.Float(), nullable=False),
        sa.Column("passability_status", sa.String(length=48), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("water_depth_cm >= 0", name="ck_water_readings_depth_nonnegative"),
    )
    op.create_index("ix_water_readings_node_id", "water_readings", ["node_id"])
    op.create_index("ix_water_readings_recorded_at", "water_readings", ["recorded_at"])

    op.create_table(
        "forecasts",
        sa.Column("forecast_id", BIGINT_PK, primary_key=True, autoincrement=True),
        sa.Column("node_id", sa.Integer(), sa.ForeignKey("sensor_nodes.node_id"), nullable=False),
        sa.Column("horizon_min", sa.Integer(), nullable=False),
        sa.Column("q10_cm", sa.Float(), nullable=False),
        sa.Column("q50_cm", sa.Float(), nullable=False),
        sa.Column("q90_cm", sa.Float(), nullable=False),
        sa.Column("predicted_status", sa.String(length=48), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("horizon_min IN (15, 30, 45, 60)", name="ck_forecasts_horizon"),
        sa.CheckConstraint("q10_cm >= 0", name="ck_forecasts_q10_nonnegative"),
        sa.CheckConstraint(
            "q10_cm <= q50_cm AND q50_cm <= q90_cm",
            name="ck_forecasts_monotonic_quantiles",
        ),
    )
    op.create_index("ix_forecasts_node_id", "forecasts", ["node_id"])
    op.create_index("ix_forecasts_issued_at", "forecasts", ["issued_at"])

    op.create_table(
        "crowd_reports",
        sa.Column("report_id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("node_id", sa.Integer(), sa.ForeignKey("sensor_nodes.node_id"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.user_id"), nullable=False),
        sa.Column("reported_status", sa.String(length=48), nullable=False),
        sa.Column("remarks", sa.Text(), nullable=True),
        sa.Column("verification_status", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "verification_status IN ('pending', 'verified', 'rejected')",
            name="ck_reports_status",
        ),
        sa.UniqueConstraint(
            "node_id", "user_id", "created_at", name="uq_reports_node_user_created"
        ),
    )
    op.create_index("ix_crowd_reports_node_id", "crowd_reports", ["node_id"])
    op.create_index("ix_crowd_reports_user_id", "crowd_reports", ["user_id"])
    op.create_index("ix_crowd_reports_created_at", "crowd_reports", ["created_at"])


def downgrade() -> None:
    op.drop_table("crowd_reports")
    op.drop_table("forecasts")
    op.drop_table("water_readings")
    op.drop_table("sensor_nodes")
    op.drop_table("users")
