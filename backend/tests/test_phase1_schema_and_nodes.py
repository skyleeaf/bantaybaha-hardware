"""Phase 1 — five-table PostgreSQL schema and the public node directory."""

from __future__ import annotations

from sqlalchemy import inspect

EXPECTED_TABLES = {
    "users",
    "sensor_nodes",
    "water_readings",
    "forecasts",
    "crowd_reports",
}


def test_database_has_exactly_the_five_specified_tables(app):
    tables = set(inspect(app.state.engine).get_table_names())
    assert tables == EXPECTED_TABLES


def test_public_nodes_endpoint_returns_both_seeded_macarthur_nodes(client):
    response = client.get("/api/nodes")

    assert response.status_code == 200
    nodes = response.json()
    assert [node["node_code"] for node in nodes] == [
        "NODE_MARULAS_01",
        "NODE_KARUHATAN_02",
    ]
    marulas, karuhatan = nodes
    assert marulas["location_name"] == "MacArthur Hwy — Barangay Marulas"
    assert karuhatan["location_name"] == "MacArthur Hwy — Barangay Karuhatan"
    assert marulas["latitude"] == 14.6567
    assert marulas["longitude"] == 120.9833
    assert karuhatan["latitude"] == 14.6880
    assert karuhatan["longitude"] == 120.9780
    assert marulas["mount_height_cm"] == 200.0
    assert marulas["is_active"] is True
    # No telemetry has arrived yet.
    assert marulas["latest_depth_cm"] is None
    assert marulas["passability_status"] is None
    assert marulas["is_online"] is False


def test_seeding_is_idempotent(db_session):
    from app.models import SensorNode
    from app.seed import seed_default_nodes

    seed_default_nodes(db_session)
    seed_default_nodes(db_session)

    nodes = db_session.query(SensorNode).order_by(SensorNode.node_id).all()
    assert [node.node_code for node in nodes] == [
        "NODE_MARULAS_01",
        "NODE_KARUHATAN_02",
    ]


def test_seed_creates_admin_and_hashes_password(db_session, app_settings):
    from app.seed import seed_admin

    admin = seed_admin(db_session, app_settings)
    assert admin.role == "admin"
    assert admin.username == app_settings.admin_username
    assert admin.password_hash != app_settings.admin_password
