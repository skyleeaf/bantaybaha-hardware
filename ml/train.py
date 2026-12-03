"""Train the 1-layer Quantile-GRU and compute held-out storm benchmarks.

Usage
-----
    python -m ml.train                 # fetch real ERA5 rainfall (cached), 80 epochs
    python -m ml.train --offline       # deterministic synthetic rainfall (CI/demo)
    python -m ml.train --epochs 40 --artifact ml/artifacts/quantile_gru.pt
"""

from __future__ import annotations

import argparse
import json
import os
import random
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import torch

from .data import (
    DEFAULT_TEST_STORMS,
    DEPTH_SCALE_CM,
    HORIZON_MINUTES,
    RAIN_SCALE_MM,
    SEQ_LEN,
    STORM_EVENTS,
    build_windows,
    dataset_metadata,
    load_storm_series,
    split_storms,
)
from .metrics import evaluate_forecasts, evaluate_per_horizon
from .quantile_gru import (
    HIDDEN_UNITS,
    QUANTILES,
    QuantileGRU,
    QuantileGRURuntime,
    pinball_loss,
)

DEFAULT_ARTIFACT = Path(__file__).resolve().parent / "artifacts" / "quantile_gru.pt"
DEFAULT_BENCHMARK = Path(__file__).resolve().parent / "artifacts" / "benchmark.json"


def _seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def _predict(model: QuantileGRU, features: np.ndarray, batch_size: int = 256) -> np.ndarray:
    model.eval()
    outputs: list[np.ndarray] = []
    with torch.no_grad():
        for start in range(0, len(features), batch_size):
            batch = torch.tensor(features[start : start + batch_size], dtype=torch.float32)
            outputs.append(model(batch).numpy())
    return np.concatenate(outputs, axis=0)


def _fit(
    model: QuantileGRU,
    features: np.ndarray,
    targets: np.ndarray,
    *,
    epochs: int,
    batch_size: int,
    learning_rate: float,
    seed: int,
) -> list[float]:
    optimizer = torch.optim.Adam(model.parameters(), lr=learning_rate)
    generator = torch.Generator().manual_seed(seed)
    x_tensor = torch.tensor(features, dtype=torch.float32)
    y_tensor = torch.tensor(targets, dtype=torch.float32)
    history: list[float] = []

    model.train()
    for _ in range(epochs):
        permutation = torch.randperm(len(x_tensor), generator=generator)
        epoch_loss = 0.0
        for start in range(0, len(x_tensor), batch_size):
            indices = permutation[start : start + batch_size]
            optimizer.zero_grad()
            predictions = model(x_tensor[indices])
            loss = pinball_loss(predictions, y_tensor[indices])
            loss.backward()
            optimizer.step()
            epoch_loss += loss.detach().item() * len(indices)
        history.append(epoch_loss / len(x_tensor))
    return history


def _persistence_band(
    last_depth: np.ndarray, train_series: dict[str, dict], quantile: float = 1.2816
) -> float:
    deltas = []
    for data in train_series.values():
        depths = np.asarray(data["depths"], dtype=float)
        deltas.extend(np.diff(depths).tolist())
    sigma = float(np.std(deltas)) if deltas else 0.0
    return quantile * sigma


def run_training(
    *,
    epochs: int = 80,
    use_network: bool = True,
    artifact_path: str | Path = DEFAULT_ARTIFACT,
    benchmark_path: str | Path = DEFAULT_BENCHMARK,
    seed: int = 42,
    batch_size: int = 64,
    learning_rate: float = 0.01,
) -> dict:
    _seed_everything(seed)
    torch.set_num_threads(min(4, os.cpu_count() or 1))

    names = list(STORM_EVENTS.keys())
    train_names, test_names = split_storms(names, DEFAULT_TEST_STORMS)
    series = load_storm_series(names, use_network=use_network)
    train_series = {name: series[name] for name in train_names}
    test_series = {name: series[name] for name in test_names}

    train_windows = build_windows(train_series)
    test_windows = build_windows(test_series)

    model = QuantileGRU(input_size=2, hidden_units=HIDDEN_UNITS)
    history = _fit(
        model,
        train_windows["X"],
        train_windows["y"] / DEPTH_SCALE_CM,  # features and targets share normalisation
        epochs=epochs,
        batch_size=batch_size,
        learning_rate=learning_rate,
        seed=seed,
    )

    predictions = _predict(model, test_windows["X"])
    q10, q50, q90 = predictions[..., 0], predictions[..., 1], predictions[..., 2]
    y_true = test_windows["y"]

    # Persistence baseline: d_hat(t+h) = d(t), with an 80% band scaled by the
    # training-set one-step volatility (a real, data-derived uncertainty).
    band_cm = _persistence_band(test_windows["last_depth"], train_series)
    base_q50 = np.repeat(test_windows["last_depth"][:, None], len(HORIZON_MINUTES), axis=1)
    base_q10 = np.clip(base_q50 - band_cm, 0.0, None)
    base_q90 = base_q50 + band_cm

    quantile_metrics = evaluate_forecasts(
        y_true, q10 * DEPTH_SCALE_CM, q50 * DEPTH_SCALE_CM, q90 * DEPTH_SCALE_CM
    )
    persistence_metrics = evaluate_forecasts(y_true, base_q10, base_q50, base_q90)

    artifact_path = Path(artifact_path)
    QuantileGRURuntime.save(
        model,
        artifact_path,
        depth_scale=DEPTH_SCALE_CM,
        rain_scale=RAIN_SCALE_MM,
        seq_len=SEQ_LEN,
    )

    metadata = dataset_metadata(series)
    benchmark = {
        "generated_at": datetime.now(UTC).isoformat(),
        "data": metadata,
        "split": {"train": train_names, "test": test_names, "unit": "whole storm event"},
        "model": {
            "architecture": "1-layer Quantile-GRU",
            "layers": 1,
            "hidden_units": HIDDEN_UNITS,
            "parameters": model.parameter_count(),
            "quantiles": list(QUANTILES),
            "horizons_min": list(HORIZON_MINUTES),
            "input_features": ["water_depth_cm", "rainfall_mm_per_15min"],
            "sequence_length": SEQ_LEN,
            "epochs": epochs,
            "batch_size": batch_size,
            "learning_rate": learning_rate,
            "seed": seed,
            "loss": "Pinball",
            "final_train_loss": round(history[-1], 6) if history else None,
        },
        "test": {
            "samples": len(y_true),
            "quantile_gru": quantile_metrics,
            "persistence": persistence_metrics,
            "per_horizon": {
                "quantile_gru": evaluate_per_horizon(
                    y_true, q10 * DEPTH_SCALE_CM, q50 * DEPTH_SCALE_CM, q90 * DEPTH_SCALE_CM
                ),
                "persistence": evaluate_per_horizon(y_true, base_q10, base_q50, base_q90),
            },
        },
        "notes": (
            "Held-out storms are never seen during training. Depth observations are "
            "generated by a calibrated linear-reservoir runoff model from the stated "
            "rainfall source; replace with field-calibrated drainage curves when "
            "LGU telemetry becomes available. All metrics are computed from this "
            "held-out test set, not hardcoded."
        ),
    }

    benchmark_path = Path(benchmark_path)
    benchmark_path.parent.mkdir(parents=True, exist_ok=True)
    benchmark_path.write_text(json.dumps(benchmark, indent=2), encoding="utf-8")

    return {
        "benchmark": benchmark,
        "artifact_path": str(artifact_path),
        "benchmark_path": str(benchmark_path),
        "model_params": model.parameter_count(),
        "final_train_loss": history[-1] if history else None,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train BantayBaha Quantile-GRU")
    parser.add_argument("--epochs", type=int, default=80)
    parser.add_argument("--offline", action="store_true", help="use synthetic rainfall fallback")
    parser.add_argument("--artifact", default=str(DEFAULT_ARTIFACT))
    parser.add_argument("--benchmark", default=str(DEFAULT_BENCHMARK))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args(argv)

    result = run_training(
        epochs=args.epochs,
        use_network=not args.offline,
        artifact_path=args.artifact,
        benchmark_path=args.benchmark,
        seed=args.seed,
    )
    benchmark = result["benchmark"]
    test = benchmark["test"]
    print(f"artifact:  {result['artifact_path']}")
    print(f"benchmark: {result['benchmark_path']}")
    print(f"params:    {result['model_params']}")
    print(
        "held-out Quantile-GRU  MAE {:.3f} cm  RMSE {:.3f} cm  coverage {:.1%}".format(
            test["quantile_gru"]["mae_cm"],
            test["quantile_gru"]["rmse_cm"],
            test["quantile_gru"]["coverage_80"],
        )
    )
    print(
        "held-out Persistence   MAE {:.3f} cm  RMSE {:.3f} cm  coverage {:.1%}".format(
            test["persistence"]["mae_cm"],
            test["persistence"]["rmse_cm"],
            test["persistence"]["coverage_80"],
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
