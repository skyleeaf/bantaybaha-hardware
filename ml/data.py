"""Storm data preparation: Open-Meteo ERA5 rainfall + drainage-runoff depths.

Design notes (academic honesty)
-------------------------------
* Rainfall comes from the Open-Meteo ERA5 archive for Valenzuela City.
* The reference implementation does not possess LGU drainage telemetry for
  Marulas/Karuhatan, so depth series are generated with a documented,
  calibrated **linear-reservoir runoff model** (a standard conceptual urban
  runoff simplification) driven by that real rainfall. Artifact metadata
  records ``depth_source = "linear-reservoir runoff from ERA5 rainfall"``.
* When the archive cannot be reached (offline CI), a deterministic synthetic
  storm hydrograph is used and labelled ``synthetic-fallback``. This keeps the
  pipeline testable without ever presenting synthetic rainfall as observed.
* Splits are strictly by whole storm event; no window may cross an event
  boundary.
"""

from __future__ import annotations

import json
import os
import zlib
from datetime import UTC, date, datetime
from pathlib import Path

import numpy as np

VALENZUELA_LAT = float(os.environ.get("VALENZUELA_LAT", 14.6880))
VALENZUELA_LON = float(os.environ.get("VALENZUELA_LON", 120.9780))
ARCHIVE_URL = os.environ.get(
    "OPEN_METEO_ARCHIVE_URL", "https://archive-api.open-meteo.com/v1/archive"
)
CACHE_DIR = Path(__file__).resolve().parent / "data" / "raw_cache"

DEPTH_SCALE_CM = 100.0
RAIN_SCALE_MM = 20.0
STEPS_PER_HOUR = 4
SEQ_LEN = 24  # six hours of 15-minute samples
HORIZON_STEPS = (1, 2, 3, 4)  # 15, 30, 45, 60 minutes
HORIZON_MINUTES = tuple(step * 15 for step in HORIZON_STEPS)

# Archived Valenzuela / Metro Manila flood events (whole-event splits).
STORM_EVENTS: dict[str, dict] = {
    "ONDOY_2009": {"start": "2009-09-24", "end": "2009-09-29", "label": "Typhoon Ondoy (Ketsana)"},
    "HABAGAT_2012": {"start": "2012-08-05", "end": "2012-08-10", "label": "Enhanced Habagat 2012"},
    "ULYSSES_2020": {
        "start": "2020-11-09",
        "end": "2020-11-14",
        "label": "Typhoon Ulysses (Vamco)",
    },
    "CARINA_2024": {"start": "2024-07-22", "end": "2024-07-27", "label": "Typhoon Carina (Gaemi)"},
}
DEFAULT_TEST_STORMS = ("ULYSSES_2020", "CARINA_2024")


def split_storms(
    names: list[str] | tuple[str, ...],
    test_storms: tuple[str, ...] = DEFAULT_TEST_STORMS,
) -> tuple[list[str], list[str]]:
    """Split whole storm events into train/test with no overlap."""
    names = list(names)
    unknown = set(test_storms) - set(names)
    if unknown:
        raise ValueError(f"Unknown test storms: {sorted(unknown)}")
    train = [name for name in names if name not in test_storms]
    test = [name for name in names if name in test_storms]
    if set(train) & set(test):
        raise AssertionError("Storm split leaked")
    if not train or not test:
        raise ValueError("Both train and test storm sets must be non-empty")
    return train, test


def synthetic_rainfall_mm_hourly(name: str, hours: int) -> np.ndarray:
    """Deterministic smooth double-burst storm hydrograph (offline fallback)."""
    rng = np.random.default_rng(zlib.crc32(name.encode("utf-8")))
    t = np.arange(hours, dtype=float)
    rain = 0.4 + 0.6 * rng.random(hours)
    for fraction, width, amplitude in ((0.30, hours / 14, 26.0), (0.62, hours / 10, 34.0)):
        center = fraction * hours + rng.uniform(-2, 2)
        rain += amplitude * np.exp(-0.5 * ((t - center) / width) ** 2)
    return np.clip(rain, 0.0, 60.0)


def fetch_archive_rainfall(
    name: str,
    *,
    use_cache: bool = True,
    timeout: float = 20.0,
) -> tuple[np.ndarray, str]:
    """Return hourly ERA5 precipitation (mm/h) for a storm from Open-Meteo."""
    event = STORM_EVENTS[name]
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{name}.json"
    if use_cache and cache_file.is_file():
        payload = json.loads(cache_file.read_text(encoding="utf-8"))
        return np.asarray(payload["precipitation"], dtype=float), "open-meteo-era5-cache"

    import requests

    params = {
        "latitude": VALENZUELA_LAT,
        "longitude": VALENZUELA_LON,
        "start_date": event["start"],
        "end_date": event["end"],
        "hourly": "precipitation",
        "timezone": "UTC",
    }
    response = requests.get(ARCHIVE_URL, params=params, timeout=timeout)
    response.raise_for_status()
    payload = response.json()
    hourly = payload.get("hourly") or {}
    values = hourly.get("precipitation")
    if not values:
        raise ValueError(f"Open-Meteo returned no precipitation for {name}")

    cleaned = np.nan_to_num(np.asarray(values, dtype=float), nan=0.0)
    cache_file.write_text(
        json.dumps(
            {
                "storm": name,
                "label": event["label"],
                "start": event["start"],
                "end": event["end"],
                "latitude": VALENZUELA_LAT,
                "longitude": VALENZUELA_LON,
                "precipitation": cleaned.tolist(),
                "fetched_at": datetime.now(UTC).isoformat(),
            }
        ),
        encoding="utf-8",
    )
    return cleaned, "open-meteo-era5"


def rainfall_to_depth_series(
    rainfall_mm_hourly: np.ndarray,
    *,
    runoff_cm_per_mm: float = 0.60,
    drainage_rate_per_step: float = 0.03,
) -> np.ndarray:
    """15-minute road-depth series from a linear-reservoir runoff model.

    ``d_{t+1} = max(0, d_t + runoff*(rain_15min) - drainage*d_t)``

    The drainage constant is calibrated so documented Valenzuela typhoon
    intensities (roughly 8-40 mm/h at the ERA5 grid point) map into the three
    MMDA bands instead of producing only ankle-deep water.
    """
    rainfall_15min = np.repeat(rainfall_mm_hourly, STEPS_PER_HOUR) / STEPS_PER_HOUR
    depths = np.zeros(len(rainfall_15min), dtype=float)
    depth = 0.0
    for index, rain in enumerate(rainfall_15min):
        depth = max(0.0, depth + runoff_cm_per_mm * rain - drainage_rate_per_step * depth)
        depths[index] = depth
    return depths


def load_storm_series(
    names: list[str] | tuple[str, ...] | None = None,
    *,
    use_network: bool = True,
) -> dict[str, dict]:
    """Load rainfall + depth series per storm, falling back to synthetic rainfall."""
    names = list(names or STORM_EVENTS.keys())
    series: dict[str, dict] = {}
    for name in names:
        event = STORM_EVENTS[name]
        start = date.fromisoformat(event["start"])
        end = date.fromisoformat(event["end"])
        hours = (end - start).days * 24

        rainfall = None
        source = "synthetic-fallback"
        if use_network:
            try:
                rainfall, source = fetch_archive_rainfall(name)
            except Exception:
                rainfall = None
        if rainfall is None:
            rainfall = synthetic_rainfall_mm_hourly(name, hours)
            source = "synthetic-fallback"

        depths = rainfall_to_depth_series(rainfall)
        series[name] = {
            "rainfall": rainfall,
            "depths": depths,
            "rainfall_source": source,
            "depth_source": "linear-reservoir runoff from rainfall",
        }
    return series


def build_windows(
    series: dict[str, dict],
    *,
    seq_len: int = SEQ_LEN,
    horizons: tuple[int, ...] = HORIZON_STEPS,
    depth_scale: float = DEPTH_SCALE_CM,
    rain_scale: float = RAIN_SCALE_MM,
) -> dict[str, np.ndarray]:
    """Sliding windows, built independently inside each storm event."""
    x_rows: list[np.ndarray] = []
    y_rows: list[np.ndarray] = []
    last_depths: list[float] = []
    storm_ids: list[int] = []
    storm_names: list[str] = []

    max_horizon = max(horizons)
    for storm_index, (name, data) in enumerate(series.items()):
        depths = np.asarray(data["depths"], dtype=float)
        rainfall = np.asarray(data["rainfall"], dtype=float)
        rain_15min = np.repeat(rainfall, STEPS_PER_HOUR) / STEPS_PER_HOUR
        limit = len(depths) - seq_len - max_horizon + 1
        for start in range(max(0, limit)):
            end = start + seq_len
            depth_window = depths[start:end]
            rain_window = rain_15min[start:end]
            features = np.stack([depth_window / depth_scale, rain_window / rain_scale], axis=-1)
            x_rows.append(features.astype(np.float32))
            y_rows.append(
                depths[end : end + max_horizon][list(np.array(horizons) - 1)].astype(np.float32)
            )
            last_depths.append(float(depths[end - 1]))
            storm_ids.append(storm_index)
            storm_names.append(name)

    if not x_rows:
        raise ValueError("No training windows could be built from the supplied series")

    return {
        "X": np.stack(x_rows),
        "y": np.stack(y_rows),
        "last_depth": np.asarray(last_depths, dtype=np.float32),
        "storm_id": np.asarray(storm_ids, dtype=np.int64),
        "storm_names": np.asarray(storm_names),
    }


def dataset_metadata(series: dict[str, dict]) -> dict:
    sources = {name: data["rainfall_source"] for name, data in series.items()}
    if all(source.startswith("open-meteo") for source in sources.values()):
        overall = "open-meteo-era5"
    elif all(source == "synthetic-fallback" for source in sources.values()):
        overall = "synthetic-fallback"
    else:
        overall = "mixed"
    return {
        "rainfall_source": overall,
        "per_storm_rainfall_source": sources,
        "depth_source": "linear-reservoir runoff from rainfall (calibrated conceptual model)",
        "location": {"latitude": VALENZUELA_LAT, "longitude": VALENZUELA_LON},
        "sampling_minutes": 15,
    }
