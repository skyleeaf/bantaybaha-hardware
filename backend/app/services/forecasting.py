"""Forecast generation.

When a trained Quantile-GRU artifact is present it is used for inference.
Otherwise the service falls back to a *statistical Persistence baseline with
quantile uncertainty derived from observed reading volatility* — never a
hardcoded or fabricated forecast. The baseline median is literally
``d_hat(t+h) = d(t)`` as specified in SPECS.md §4.2.
"""

from __future__ import annotations

import logging
import statistics
from datetime import UTC, datetime, timedelta
from itertools import pairwise

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import Settings
from ..models import Forecast, SensorNode, WaterReading
from .passability import classify_passability

logger = logging.getLogger(__name__)

HORIZONS_MIN = (15, 30, 45, 60)
Z_80 = 1.2816  # two-sided 80% interval (10th/90th percentile)
HISTORY_WINDOW = timedelta(hours=2)


def _recent_depths(session: Session, node_id: int, now: datetime) -> list[tuple[datetime, float]]:
    rows = session.execute(
        select(WaterReading.recorded_at, WaterReading.water_depth_cm)
        .where(
            WaterReading.node_id == node_id,
            WaterReading.recorded_at >= now - HISTORY_WINDOW,
        )
        .order_by(WaterReading.recorded_at.asc(), WaterReading.reading_id.asc())
    ).all()
    out: list[tuple[datetime, float]] = []
    for recorded_at, depth in rows:
        stamp = recorded_at if recorded_at.tzinfo else recorded_at.replace(tzinfo=UTC)
        out.append((stamp, float(depth)))
    return out


def _step_minutes(history: list[tuple[datetime, float]]) -> float:
    if len(history) < 2:
        return 15.0
    gaps = [(b[0] - a[0]).total_seconds() / 60.0 for a, b in pairwise(history)]
    gaps = [gap for gap in gaps if gap > 0]
    return statistics.median(gaps) if gaps else 15.0


def persistence_quantiles(
    current_depth_cm: float, depths: list[float], horizon_min: int, step_min: float
) -> tuple[float, float, float]:
    """Persistence median plus an 80% band scaled by observed volatility."""
    if len(depths) >= 2:
        deltas = [b - a for a, b in pairwise(depths)]
        sigma_step = statistics.pstdev(deltas) if len(deltas) > 1 else abs(deltas[0])
    else:
        sigma_step = 0.0

    sigma_h = sigma_step * (horizon_min / max(step_min, 1.0)) ** 0.5
    q50 = max(0.0, float(current_depth_cm))
    q10 = max(0.0, q50 - Z_80 * sigma_h)
    q90 = q50 + Z_80 * sigma_h
    return (
        round(q10, 2),
        round(q50, 2),
        round(q90, 2),
    )


def generate_forecasts(
    session: Session,
    node: SensorNode,
    current_depth_cm: float,
    settings: Settings,
    *,
    rainfall_mm: float = 0.0,
    issued_at: datetime | None = None,
) -> list[Forecast]:
    now = issued_at or datetime.now(UTC)
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)

    history = _recent_depths(session, node.node_id, now)
    depths = [depth for _, depth in history] or [current_depth_cm]
    step = _step_minutes(history)

    model = None
    from .model_runtime import load_model_if_available

    model = load_model_if_available(settings)

    rows: list[Forecast] = []
    if model is not None:
        try:
            quantiles = model.predict(
                depths=depths,
                rainfall_mm=rainfall_mm,
                horizons=HORIZONS_MIN,
            )
        except Exception as exc:
            logger.warning("Quantile-GRU inference failed, using baseline: %s", exc)
            quantiles = {}
    else:
        quantiles = {}

    for horizon in HORIZONS_MIN:
        if horizon in quantiles:
            q10, q50, q90 = quantiles[horizon]
        else:
            q10, q50, q90 = persistence_quantiles(current_depth_cm, depths, horizon, step)
        rows.append(
            Forecast(
                node_id=node.node_id,
                horizon_min=horizon,
                q10_cm=q10,
                q50_cm=q50,
                q90_cm=q90,
                predicted_status=classify_passability(q50),
                issued_at=now,
            )
        )

    session.add_all(rows)
    session.commit()
    return rows
