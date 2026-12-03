# BantayBaha ML — 1-layer Quantile-GRU

Lightweight probabilistic nowcasting of street water depth at **15, 30, 45
and 60 minutes** for the MacArthur Highway corridor.

## What is real and what is modelled

| Input | Source |
| --- | --- |
| Rainfall | **Open-Meteo ERA5 archive** for 14.6880 N, 120.9780 E (Valenzuela City), cached under `ml/data/raw_cache/` |
| Depth observations | **Calibrated linear-reservoir runoff model** driven by that rainfall, because the study does not have LGU drainage telemetry |
| Model metrics | **Computed** on held-out whole storm events, written to `ml/artifacts/benchmark.json` |

The depth series is not presented as field-measured drainage data. It is a
standard conceptual urban runoff simplification:

```
rain_15min = rain_hourly / 4
depth[t+1] = max(0, depth[t] + runoff·rain_15min − drainage·depth[t])
runoff = 0.60 cm/mm, drainage = 0.03 per 15 min
```

The drainage constant is calibrated so documented typhoon hourly intensities
map into the three MMDA bands rather than producing ankle-deep water. When
field-calibrated drainage curves become available, replace
`rainfall_to_depth_series` and retrain; the split, model and metric code do not
change.

## Storm events and split discipline

| Storm | Period | Role |
| --- | --- | --- |
| Typhoon Ondoy (Ketsana) | 2009-09-24 → 2009-09-29 | train |
| Enhanced Habagat | 2012-08-05 → 2012-08-10 | train |
| Typhoon Ulysses (Vamco) | 2020-11-09 → 2020-11-14 | held-out test |
| Typhoon Carina (Gaemi) | 2024-07-22 → 2024-07-27 | held-out test |

Splitting is **by whole storm event**. Sliding windows are built independently
inside one storm; a window can never straddle an event boundary. The test
storms are never seen during fitting.

## Architecture

- Input: 24 steps × 2 features (depth cm / 100, rain mm per 15 min / 20) = 6 h.
- One `nn.GRU` layer, 32 hidden units.
- Linear head → 4 horizons × 3 quantiles.
- Quantiles are parameterised so `0 ≤ q10 ≤ q50 ≤ q90` holds by construction:
  - `q50 = max(0, d_last + Δ)`
  - `q10 = max(0, q50 − softplus(spread_low))`
  - `q90 = q50 + softplus(spread_high)`
- Loss: mean Pinball loss at τ ∈ {0.10, 0.50, 0.90}.
- The head is initialised to the persistence baseline (`Δ = 0`, small
  spreads), so the untrained model is exactly `d̂(t+h) = d(t)`.

## Train and benchmark

```bash
# from the repository root, using the backend virtualenv
backend/.venv/bin/python -m ml.train                 # fetch/cache real ERA5 rainfall
backend/.venv/bin/python -m ml.train --offline       # deterministic synthetic rainfall (CI)
backend/.venv/bin/python -m ml.train --epochs 350    # current committed artifact
```

Outputs:

- `ml/artifacts/quantile_gru.pt` — model state dict + scaler constants.
- `ml/artifacts/benchmark.json` — held-out metrics and provenance.
- The FastAPI backend loads the artifact if present; otherwise it serves the
  persistence baseline with an 80% band derived from observed volatility.
  It never invents a forecast.

## Metrics

- **MAE / RMSE** of the median forecast in cm.
- **80% interval coverage**: fraction of observations inside `[q10, q90]`
  (target ≈ 0.80).
- **Threshold detection rate** at 15 cm and 40 cm: recall of crossings.
- **Threshold accuracy**: binary classification agreement.
- **Mean alert lead time**: average horizon credited when a crossing was both
  observed and forecast.

Current committed artifact (350 epochs, CPU, seed 42):

| Metric | Quantile-GRU | Persistence |
| --- | ---: | ---: |
| MAE | 0.275 cm | 0.454 cm |
| RMSE | 1.028 cm | 1.235 cm |
| 80% coverage | 78.3% | 74.1% |
| ≥15 cm detection | 94.9% | 95.5% |
| >40 cm detection | 94.7% | 95.2% |
| Mean lead time (15 cm) | 37.2 min | 37.1 min |

Threshold detection rates are nearly tied because the series is smooth and
persistence is a strong baseline; the GRU's advantage is in error and interval
coverage, especially at 45–60 minutes. These numbers are computed from the
held-out storms each time you run `ml.train`; inspect `benchmark.json` for the
authoritative artifact, storm provenance and per-horizon breakdown.

## Tests

```bash
backend/.venv/bin/pytest backend/tests/test_phase4_ml.py -q
```

Covers quantile monotonicity/non-negativity, hand-computed Pinball loss,
storm-level split isolation, window containment, metric math, a full offline
training smoke run, runtime inference, and the admin benchmark endpoint.
