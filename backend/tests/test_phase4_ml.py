"""Phase 4 — 1-layer Quantile-GRU, leakage-free storm split, real metrics."""

from __future__ import annotations

import json

import numpy as np
import pytest
import torch

from tests.conftest import auth_header

STORM_NAMES = ("ONDOY_2009", "HABAGAT_2012", "ULYSSES_2020", "CARINA_2024")


def test_runoff_calibration_reaches_the_submerged_band_for_typhoon_intensity():
    from ml.data import rainfall_to_depth_series

    typhoon_hour = np.full(48, 8.6)  # mm/h, Carina-scale hourly intensity
    depths = rainfall_to_depth_series(typhoon_hour)
    assert depths.max() > 40.0  # calibrates the series into the red MMDA band

    drizzle_hour = np.full(48, 1.0)
    assert rainfall_to_depth_series(drizzle_hour).max() < 15.0


def test_quantile_head_always_outputs_nonnegative_ordered_quantiles():
    from ml.quantile_gru import QuantileGRU

    torch.manual_seed(0)
    model = QuantileGRU(input_size=2, hidden_units=32)
    logits = model(torch.randn(64, 24, 2))

    assert logits.shape == (64, 4, 3)  # 4 horizons x 3 quantiles
    q10, q50, q90 = logits[..., 0], logits[..., 1], logits[..., 2]
    assert torch.all(q10 >= 0)
    assert torch.all(q10 <= q50)
    assert torch.all(q50 <= q90)


def test_pinball_loss_matches_hand_computed_value():
    from ml.quantile_gru import pinball_loss

    predictions = torch.tensor([[[10.0, 12.0, 15.0]]])  # q10, q50, q90
    targets = torch.tensor([[20.0]])
    # q10: 0.10*(20-10)=1.0 ; q50: 0.50*(20-12)=4.0 ; q90: 0.90*(20-15)=4.5
    expected = (1.0 + 4.0 + 4.5) / 3.0
    assert pinball_loss(predictions, targets).item() == pytest.approx(expected, rel=1e-5)


def test_storm_split_never_leaks_one_storm_into_both_sides():
    from ml.data import split_storms

    train, test = split_storms(STORM_NAMES, test_storms=("ULYSSES_2020", "CARINA_2024"))
    assert set(train) == {"ONDOY_2009", "HABAGAT_2012"}
    assert set(test) == {"ULYSSES_2020", "CARINA_2024"}
    assert set(train).isdisjoint(test)


def test_windows_are_built_within_a_single_storm_event():
    from ml.data import build_windows

    series = {
        "STORM_A": {"depths": np.linspace(0, 50, 200), "rainfall": np.zeros(200)},
        "STORM_B": {"depths": np.linspace(60, 10, 200), "rainfall": np.ones(200)},
    }
    windows = build_windows(series, seq_len=24, horizons=(1, 2, 3, 4))
    # Every window's target must belong to the same storm as its input; the
    # builder records this explicitly so leakage can be asserted.
    assert len(windows["storm_id"]) == len(windows["X"])
    ids_a = windows["storm_id"] == 0
    depths = windows["y"]
    # Storm A ends at 50, storm B starts at 60: targets cannot cross over.
    assert np.all(depths[ids_a] <= 50.0 + 1e-9)
    assert np.all(depths[~ids_a] >= 10.0 - 1e-9)


def test_error_metrics_match_hand_computation():
    from ml.metrics import error_metrics

    y_true = np.array([[10.0, 20.0]])
    y_pred = np.array([[12.0, 17.0]])
    mae, rmse = error_metrics(y_true, y_pred)
    assert mae == pytest.approx(2.5)
    assert rmse == pytest.approx(np.sqrt(6.5))


def test_interval_coverage_and_threshold_metrics():
    from ml.metrics import interval_coverage, threshold_detection

    y = np.array([5.0, 15.0, 30.0, 45.0])
    q10 = np.array([0.0, 10.0, 20.0, 50.0])
    q90 = np.array([10.0, 20.0, 40.0, 60.0])
    assert interval_coverage(y, q10, q90) == pytest.approx(0.75)

    pred = np.array([4.0, 16.0, 25.0, 14.0])
    detection = threshold_detection(y, pred, threshold=15.0)
    # actual >= 15 at indices 1,2,3; predicted >= 15 at 1,2 only -> 2/3.
    assert detection == pytest.approx(2 / 3)


def test_full_training_produces_an_artifact_and_real_benchmark(tmp_path):
    from ml.train import run_training

    artifact = tmp_path / "quantile_gru.pt"
    benchmark_path = tmp_path / "benchmark.json"
    result = run_training(
        epochs=1,
        use_network=False,
        artifact_path=artifact,
        benchmark_path=benchmark_path,
        seed=7,
    )

    assert artifact.is_file()
    payload = json.loads(benchmark_path.read_text())
    assert payload["split"]["train"] == ["ONDOY_2009", "HABAGAT_2012"]
    assert payload["split"]["test"] == ["ULYSSES_2020", "CARINA_2024"]
    assert payload["model"]["hidden_units"] == 32
    assert payload["model"]["layers"] == 1

    for key in ("quantile_gru", "persistence"):
        metrics = payload["test"][key]
        for field in ("mae_cm", "rmse_cm", "coverage_80", "thresholds"):
            assert field in metrics
        assert np.isfinite(metrics["mae_cm"])
        assert np.isfinite(metrics["rmse_cm"])
        for threshold in ("15", "40"):
            assert 0.0 <= metrics["thresholds"][threshold]["detection_rate"] <= 1.0
            assert metrics["thresholds"][threshold]["mean_lead_time_min"] >= 0.0
        # At least one metric must be a real computed float, never a placeholder.
        assert isinstance(metrics["mae_cm"], float)
    assert result["model_params"] > 0


def test_runtime_predict_returns_monotonic_quantiles_for_all_horizons(tmp_path):
    from ml.quantile_gru import QuantileGRU, QuantileGRURuntime

    artifact = tmp_path / "model.pt"
    QuantileGRURuntime.save(
        QuantileGRU(input_size=2, hidden_units=32),
        artifact,
        depth_scale=100.0,
        rain_scale=20.0,
        seq_len=24,
    )
    runtime = QuantileGRURuntime.load(artifact)
    predictions = runtime.predict(
        depths=[5.0, 8.0, 12.0, 18.0, 25.0, 22.0],
        rainfall_mm=3.0,
    )

    assert set(predictions) == {15, 30, 45, 60}
    for q10, q50, q90 in predictions.values():
        assert 0 <= q10 <= q50 <= q90


def test_admin_benchmark_endpoint_returns_computed_artifact(
    client, admin_token, motorist_token, app
):
    path = app.state.settings.ml_benchmark_path
    payload = {
        "generated_at": "2026-01-01T00:00:00Z",
        "test": {"quantile_gru": {"mae_cm": 3.42, "rmse_cm": 4.81}},
    }
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle)

    denied = client.get("/api/admin/benchmarks", headers=auth_header(motorist_token))
    assert denied.status_code == 403

    allowed = client.get("/api/admin/benchmarks", headers=auth_header(admin_token))
    assert allowed.status_code == 200
    assert allowed.json()["test"]["quantile_gru"]["mae_cm"] == 3.42


def test_telemetry_uses_trained_artifact_when_present(client, app, db_session):
    """Once an artifact exists, ingest must serve model output, not the baseline."""
    from ml.quantile_gru import QuantileGRU, QuantileGRURuntime

    artifact = app.state.settings.ml_artifact_path
    torch.manual_seed(11)
    QuantileGRURuntime.save(
        QuantileGRU(input_size=2, hidden_units=32),
        artifact,
        depth_scale=100.0,
        rain_scale=20.0,
        seq_len=24,
    )
    runtime = QuantileGRURuntime.load(artifact)
    expected = runtime.predict(depths=[33.0], rainfall_mm=0.0)

    response = client.post(
        "/api/telemetry",
        json={"node_code": "NODE_MARULAS_01", "water_depth_cm": 33.0},
        headers={"X-Gateway-Key": "test-only-gateway-key"},
    )
    assert response.status_code == 201, response.text

    from app.models import Forecast

    stored = db_session.query(Forecast).order_by(Forecast.horizon_min).all()
    assert len(stored) == 4
    for row in stored:
        assert (row.q10_cm, row.q50_cm, row.q90_cm) == pytest.approx(expected[row.horizon_min])


def test_benchmark_endpoint_is_honest_when_no_artifact_exists(client, admin_token):
    response = client.get("/api/admin/benchmarks", headers=auth_header(admin_token))
    assert response.status_code == 503
    assert "No benchmark artifact" in response.json()["detail"]
