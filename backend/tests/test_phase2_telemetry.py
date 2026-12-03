"""Phase 2 — gateway-authenticated telemetry, MMDA thresholds, forecasts."""

from __future__ import annotations

from datetime import UTC

import pytest

GATEWAY_KEY = "test-only-gateway-key"
TELEMETRY_URL = "/api/telemetry"


def _post(client, payload, key=GATEWAY_KEY):
    headers = {"X-Gateway-Key": key} if key is not None else {}
    return client.post(TELEMETRY_URL, json=payload, headers=headers)


@pytest.mark.parametrize(
    "depth,status",
    [
        (0.0, "Passable to Light Vehicles"),
        (14.9, "Passable to Light Vehicles"),
        (15.0, "Trucks Only / Caution"),
        (40.0, "Trucks Only / Caution"),
        (40.1, "Submerged / Not Passable"),
        (120.0, "Submerged / Not Passable"),
    ],
)
def test_mmda_passability_threshold_boundaries(depth, status):
    from app.services.passability import classify_passability

    assert classify_passability(depth) == status


def test_telemetry_without_gateway_key_is_rejected(client):
    response = _post(client, {"node_code": "NODE_MARULAS_01", "water_depth_cm": 12.0}, key=None)
    assert response.status_code == 401
    assert "gateway" in response.json()["detail"].lower()


def test_telemetry_with_wrong_gateway_key_is_rejected(client):
    response = _post(client, {"node_code": "NODE_MARULAS_01", "water_depth_cm": 12.0}, key="nope")
    assert response.status_code == 401


def test_telemetry_rejects_unknown_node_code(client):
    response = _post(client, {"node_code": "NODE_UNKNOWN_99", "water_depth_cm": 12.0})
    assert response.status_code == 404


def test_telemetry_rejects_negative_depth(client):
    response = _post(client, {"node_code": "NODE_MARULAS_01", "water_depth_cm": -0.1})
    assert response.status_code == 422


def test_telemetry_persists_reading_and_classifies_passability(client, db_session):
    from app.models import WaterReading

    response = _post(
        client,
        {
            "node_code": "NODE_MARULAS_01",
            "water_depth_cm": 24.0,
            "air_gap_cm": 176.0,
            "rssi": -68,
            "battery_v": 3.95,
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["water_depth_cm"] == 24.0
    assert body["passability_status"] == "Trucks Only / Caution"
    assert body["rainfall_mm"] == 0.0  # Open-Meteo disabled in tests

    saved = db_session.query(WaterReading).one()
    assert saved.node_id == 2 or saved.node_id == 1  # resolved by node_code
    assert saved.passability_status == "Trucks Only / Caution"


def test_telemetry_generates_four_monotonic_nonnegative_forecasts(client, db_session):
    from app.models import Forecast
    from app.services.passability import classify_passability

    _post(client, {"node_code": "NODE_KARUHATAN_02", "water_depth_cm": 22.0})
    forecasts = db_session.query(Forecast).order_by(Forecast.horizon_min).all()

    assert [f.horizon_min for f in forecasts] == [15, 30, 45, 60]
    for forecast in forecasts:
        assert 0 <= forecast.q10_cm <= forecast.q50_cm <= forecast.q90_cm
        assert classify_passability(forecast.q50_cm) == forecast.predicted_status
    assert len({f.issued_at for f in forecasts}) == 1


def test_public_nodes_show_latest_depth_and_online_status(client):
    _post(client, {"node_code": "NODE_MARULAS_01", "water_depth_cm": 6.5})
    nodes = {n["node_code"]: n for n in client.get("/api/nodes").json()}

    marulas = nodes["NODE_MARULAS_01"]
    assert marulas["latest_depth_cm"] == 6.5
    assert marulas["passability_status"] == "Passable to Light Vehicles"
    assert marulas["is_online"] is True
    assert marulas["last_seen"] is not None

    karuhatan = nodes["NODE_KARUHATAN_02"]
    assert karuhatan["latest_depth_cm"] is None
    assert karuhatan["is_online"] is False


def test_public_history_and_forecast_endpoints(client):
    _post(client, {"node_code": "NODE_MARULAS_01", "water_depth_cm": 11.0})
    nodes = {n["node_code"]: n for n in client.get("/api/nodes").json()}
    node_id = nodes["NODE_MARULAS_01"]["node_id"]

    readings = client.get(f"/api/nodes/{node_id}/readings").json()
    assert len(readings) == 1
    assert readings[0]["water_depth_cm"] == 11.0

    forecasts = client.get(f"/api/nodes/{node_id}/forecasts").json()
    assert {f["horizon_min"] for f in forecasts} == {15, 30, 45, 60}
    assert all(0 <= f["q10_cm"] <= f["q50_cm"] <= f["q90_cm"] for f in forecasts)


def test_telemetry_timestamps_are_explicit_utc(client):
    """Naive timestamps would be read as local time in the browser.

    Every timestamp crossing the API boundary must carry a UTC designator so
    the portal's relative times and chart axis are correct in UTC+8.
    """
    response = _post(client, {"node_code": "NODE_MARULAS_01", "water_depth_cm": 9.0})
    assert response.status_code == 201
    assert response.json()["recorded_at"].endswith("Z")

    node = client.get("/api/nodes").json()[0]
    assert node["last_seen"].endswith("Z")

    forecast = client.get(f"/api/nodes/{node['node_id']}/forecasts").json()[0]
    assert forecast["issued_at"].endswith("Z")


def test_open_meteo_client_parses_current_hour_precipitation():
    from datetime import datetime

    from app.services.weather import rainfall_for_now

    now = datetime(2026, 7, 24, 13, 20, tzinfo=UTC)
    payload = {
        "hourly": {
            "time": ["2026-07-24T12:00", "2026-07-24T13:00", "2026-07-24T14:00"],
            "precipitation": [0.4, 3.2, 5.0],
        }
    }
    assert rainfall_for_now(payload, now) == pytest.approx(3.2)


def test_simulator_rising_receding_profile_is_continuous_and_stays_nonnegative():
    import importlib.util
    from pathlib import Path

    path = Path(__file__).resolve().parents[2] / "firmware" / "sim_node.py"
    spec = importlib.util.spec_from_file_location("sim_node", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    samples = module.rising_receding_profile(duration_s=60, peak_cm=55.0, interval_s=10)
    depths = [s["water_depth_cm"] for s in samples]
    assert len(depths) == 6
    assert min(depths) >= 0
    assert max(depths) == pytest.approx(55.0, abs=1.0)
    assert depths[0] < depths[2] and depths[-1] < depths[2]
