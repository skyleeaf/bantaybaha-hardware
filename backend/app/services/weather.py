"""Open-Meteo rainfall client for the Valenzuela City corridor.

The live hourly precipitation value is attached to every telemetry reading.
Network failures are non-fatal: the reading is still stored with 0.0 mm and
the failure is logged, because a disconnected weather API must never block
sensor ingestion during a flood event.
"""

from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable
from datetime import UTC, datetime

import requests

from ..config import Settings

logger = logging.getLogger(__name__)

_CACHE_TTL_SECONDS = 600
_cache_lock = threading.Lock()
_cache: dict[tuple[float, float], tuple[float, float]] = {}


def rainfall_for_now(payload: dict, now: datetime | None = None) -> float:
    """Return the precipitation (mm) for the hour containing ``now``.

    Open-Meteo returns parallel ``hourly.time`` / ``hourly.precipitation``
    arrays in local ISO-8601 format. We take the latest hour at or before
    ``now`` so a reading at 13:20 receives the 13:00 hourly value.
    """
    now = now or datetime.now(UTC)
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)

    hourly = payload.get("hourly") or {}
    times = hourly.get("time") or []
    values = hourly.get("precipitation") or []
    if not times or not values:
        return 0.0

    chosen: float | None = None
    for raw_time, raw_value in zip(times, values, strict=False):
        try:
            stamp = datetime.fromisoformat(str(raw_time))
        except ValueError:
            continue
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=UTC)
        if stamp <= now and raw_value is not None:
            chosen = float(raw_value)
    if chosen is None:
        # Before the first recorded hour: use the earliest available value.
        chosen = float(values[0]) if values[0] is not None else 0.0
    return max(0.0, round(chosen, 2))


def _default_fetch_json(url: str, params: dict, timeout: float) -> dict:
    response = requests.get(url, params=params, timeout=timeout)
    response.raise_for_status()
    return response.json()


def fetch_current_rainfall(
    settings: Settings,
    *,
    now: datetime | None = None,
    fetch_json: Callable[[str, dict, float], dict] | None = None,
) -> float:
    """Fetch the current hourly rainfall for Valenzuela City (cached 10 min)."""
    if not settings.open_meteo_enabled:
        return 0.0

    key = (settings.valenzuela_lat, settings.valenzuela_lon)
    cached = _cache.get(key)
    if cached and time.monotonic() - cached[0] < _CACHE_TTL_SECONDS:
        return cached[1]

    params = {
        "latitude": settings.valenzuela_lat,
        "longitude": settings.valenzuela_lon,
        "hourly": "precipitation",
        "past_days": 1,
        "forecast_days": 1,
        "timezone": "UTC",
    }
    fetch = fetch_json or _default_fetch_json
    try:
        payload = fetch(
            settings.open_meteo_forecast_url,
            params,
            settings.weather_request_timeout_seconds,
        )
        rainfall = rainfall_for_now(payload, now)
    except Exception as exc:
        logger.warning("Open-Meteo rainfall lookup failed: %s", exc)
        return 0.0

    with _cache_lock:
        _cache[key] = (time.monotonic(), rainfall)
    return rainfall


def clear_cache() -> None:
    with _cache_lock:
        _cache.clear()
