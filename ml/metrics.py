"""Benchmark metrics for held-out storm evaluation (SPECS.md §7).

Every number returned here is computed from predictions and observations.
Nothing is hardcoded. If a threshold never occurs in the held-out set, its
detection rate is reported as 0.0 and ``samples`` records that fact.
"""

from __future__ import annotations

import numpy as np

THRESHOLDS_CM = (15.0, 40.0)


def error_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> tuple[float, float]:
    y_true = np.asarray(y_true, dtype=float).ravel()
    y_pred = np.asarray(y_pred, dtype=float).ravel()
    if y_true.size == 0:
        return 0.0, 0.0
    error = y_true - y_pred
    return float(np.mean(np.abs(error))), float(np.sqrt(np.mean(error**2)))


def interval_coverage(y_true: np.ndarray, q10: np.ndarray, q90: np.ndarray) -> float:
    y_true = np.asarray(y_true, dtype=float).ravel()
    if y_true.size == 0:
        return 0.0
    inside = (y_true >= np.asarray(q10).ravel()) & (y_true <= np.asarray(q90).ravel())
    return float(np.mean(inside))


def threshold_detection(y_true: np.ndarray, y_pred: np.ndarray, threshold: float) -> float:
    """Recall of threshold exceedance: predicted >= threshold among actual >= threshold."""
    y_true = np.asarray(y_true, dtype=float).ravel()
    y_pred = np.asarray(y_pred, dtype=float).ravel()
    actual = y_true >= threshold
    if not np.any(actual):
        return 0.0
    return float(np.mean(y_pred[actual] >= threshold))


def threshold_accuracy(y_true: np.ndarray, y_pred: np.ndarray, threshold: float) -> float:
    y_true = np.asarray(y_true, dtype=float).ravel() >= threshold
    y_pred = np.asarray(y_pred, dtype=float).ravel() >= threshold
    return float(np.mean(y_true == y_pred))


def mean_alert_lead_time_min(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    threshold: float,
    horizons_min: tuple[int, ...] = (15, 30, 45, 60),
) -> float:
    """Average lead time (minutes) of correctly anticipated crossings.

    For each forecast window and horizon where both the observation and the
    median forecast are at/above ``threshold``, the horizon is credited. The
    metric therefore answers: *when we did warn, how far ahead were we?*
    """
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)
    if y_true.ndim == 1:
        y_true = y_true.reshape(1, -1)
        y_pred = y_pred.reshape(1, -1)
    credits: list[float] = []
    for row_true, row_pred in zip(y_true, y_pred, strict=True):
        for index, horizon in enumerate(horizons_min[: row_true.shape[0]]):
            if row_true[index] >= threshold and row_pred[index] >= threshold:
                credits.append(float(horizon))
    return float(np.mean(credits)) if credits else 0.0


def evaluate_forecasts(
    y_true: np.ndarray,
    q10: np.ndarray,
    q50: np.ndarray,
    q90: np.ndarray,
    horizons_min: tuple[int, ...] = (15, 30, 45, 60),
) -> dict:
    mae, rmse = error_metrics(y_true, q50)
    thresholds = {}
    for threshold in THRESHOLDS_CM:
        thresholds[f"{threshold:.0f}"] = {
            "accuracy": round(threshold_accuracy(y_true, q50, threshold), 4),
            "detection_rate": round(threshold_detection(y_true, q50, threshold), 4),
            "mean_lead_time_min": round(
                mean_alert_lead_time_min(y_true, q50, threshold, horizons_min), 2
            ),
            "observed_crossings": int(np.sum(np.asarray(y_true) >= threshold)),
        }
    return {
        "mae_cm": round(mae, 4),
        "rmse_cm": round(rmse, 4),
        "coverage_80": round(interval_coverage(y_true, q10, q90), 4),
        "thresholds": thresholds,
    }


def evaluate_per_horizon(
    y_true: np.ndarray,
    q10: np.ndarray,
    q50: np.ndarray,
    q90: np.ndarray,
    horizons_min: tuple[int, ...] = (15, 30, 45, 60),
) -> dict[str, dict]:
    result: dict[str, dict] = {}
    for index, horizon in enumerate(horizons_min):
        mae, rmse = error_metrics(y_true[:, index], q50[:, index])
        result[f"{horizon}"] = {
            "mae_cm": round(mae, 4),
            "rmse_cm": round(rmse, 4),
            "coverage_80": round(
                interval_coverage(y_true[:, index], q10[:, index], q90[:, index]), 4
            ),
        }
    return result
