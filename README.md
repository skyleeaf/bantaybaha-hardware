# BantayBaha — Hardware & IoT Track (Proposal 08)

**Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City**

Two solar-backed ESP32 ultrasonic LoRa nodes at the MacArthur Highway choke
points in **Barangay Marulas** and **Barangay Karuhatan** stream water depth to
a FastAPI service. The service attaches Open-Meteo rainfall, classifies road
passability against MMDA bands, runs a lightweight **1-layer PyTorch
Quantile-GRU** for 15/30/45/60-minute depth quantiles, and exposes a live
**React + TypeScript + Tailwind + Leaflet** portal with administrator-verified
motorist confirmations.

> **Academic prototype notice.** Sensor readings and forecasts are decision-support
> outputs, not official government road-closure orders. Hardware accuracy is validated
> in a controlled water container; the system does not replace local government advisories.

---

## What is in this repository

| Area | Delivered |
| --- | --- |
| **Database** | Exactly five PostgreSQL tables: `users`, `sensor_nodes`, `water_readings`, `forecasts`, `crowd_reports`. Alembic migration included. |
| **Gateway ingestion** | `POST /api/telemetry` protected by `X-Gateway-Key`, validation, Open-Meteo rainfall attachment, MMDA classification, forecast generation. |
| **Auth & roles** | JWT login, salted bcrypt hashes, roles `motorist` / `admin`; public guests are unauthenticated readers. |
| **Crowdsourcing** | Motorist sightings saved `pending`; only an admin can verify/reject; only `verified` reports are public. |
| **Forecasting** | 1-layer Quantile-GRU (32 hidden units), Pinball loss, horizons {15,30,45,60}, quantiles {0.10,0.50,0.90}, monotonic non-negative outputs, Persistence baseline. |
| **Benchmark** | Whole-storm split, held-out Ulysses 2020 + Carina 2024, real computed MAE/RMSE/coverage/threshold detection/lead time in `ml/artifacts/benchmark.json`, served at `GET /api/admin/benchmarks`. |
| **Portal** | Live Leaflet map, node cards, forecast fan chart, verified sightings, motorist modal, admin desk (queue, node health, model benchmark), academic notice. |
| **Firmware** | PlatformIO sketches for node TX (5-ping median, LoRa, deep sleep) and gateway RX (LoRa → Wi-Fi HTTP). Both compile. |
| **Simulator** | `firmware/sim_node.py` replays a rising/receding container curve through the same authenticated ingestion endpoint. |
| **Packaging** | `docker-compose.yml` (PostgreSQL 16 + FastAPI + nginx-served frontend), Dockerfiles, `.dockerignore`. |

---

## Quick start

### Option A — Docker Compose

```bash
cp .env.example .env
# Edit .env: replace every CHANGE_ME value with local secrets.
docker compose up --build
```

- Portal: <http://localhost:3000>
- API docs: <http://localhost:8000/docs>
- Health: <http://localhost:8000/health>

The backend runs `alembic upgrade head` on start, seeds Node 1 and Node 2, and
creates the administrator from `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

> Docker Compose was authored and the migration was verified against a fresh
> SQLite database, but Docker itself was not installed in the development
> environment used to build this repository. See **Verification** for what was
> executed.

### Option B — Local without Docker

PostgreSQL is the target database. For local development and tests the SQLAlchemy
layer also accepts SQLite (`DATABASE_URL=sqlite:///./bantaybaha.db`, the default).

```bash
# Backend
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu
.venv/bin/alembic upgrade head

export DATABASE_URL=sqlite:///./bantaybaha.db
export JWT_SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
export GATEWAY_API_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD="choose-a-local-admin-password"
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```bash
# Frontend (new terminal)
cd frontend
npm install
VITE_API_BASE_URL=http://localhost:8000 npm run dev
```

Open <http://localhost:5173>. Register a motorist in the portal; the
administrator is seeded from the environment.

### Stream demo telemetry

```bash
GATEWAY_API_KEY=<the same key> backend/.venv/bin/python firmware/sim_node.py \
  --url http://localhost:8000 \
  --node NODE_MARULAS_01 \
  --peak 55 --duration 180 --interval 5 --speed 8
```

Every reading goes through `POST /api/telemetry`; nothing is injected into the
database or the UI.

---

## Architecture

```mermaid
flowchart LR
    subgraph EDGE[IoT edge]
        N1[Node 1 · Marulas<br/>ESP32 + ultrasonic + SX1278]
        N2[Node 2 · Karuhatan<br/>ESP32 + ultrasonic + SX1278]
        GW[ESP32 LoRa gateway<br/>Wi-Fi HTTP forwarder]
        N1 -->|433 MHz JSON| GW
        N2 -->|433 MHz JSON| GW
    end

    METEO[Open-Meteo<br/>live + ERA5 archive]
    SIM[firmware/sim_node.py]

    subgraph API[FastAPI + PostgreSQL]
        ING[Telemetry ingest<br/>X-Gateway-Key]
        FC[Quantile-GRU inference<br/>Persistence fallback]
        REP[Reports + admin verification]
        DB[(5 tables)]
        ING <--> DB
        FC <--> DB
        REP <--> DB
    end

    subgraph WEB[React portal]
        MAP[Leaflet risk map]
        CHART[15–60 min quantile chart]
        ADMIN[Admin desk]
    end

    GW -->|JSON| ING
    SIM -->|JSON| ING
    METEO -->|rainfall| ING
    WEB <-->|REST| API
```

### Backend endpoints

| Method | Endpoint | Access |
| --- | --- | --- |
| `POST` | `/api/auth/register` | public (creates `motorist`) |
| `POST` | `/api/auth/login` | public |
| `GET` | `/api/auth/me` | JWT |
| `POST` | `/api/telemetry` | `X-Gateway-Key` |
| `GET` | `/api/nodes` | public |
| `GET` | `/api/nodes/{id}/readings` | public |
| `GET` | `/api/nodes/{id}/forecasts` | public |
| `GET` | `/api/reports?status=verified` | public (only `verified` accepted) |
| `POST` | `/api/reports` | motorist JWT |
| `GET` | `/api/admin/reports/pending` | admin JWT |
| `PATCH` | `/api/admin/reports/{id}/verify` | admin JWT (`verified` / `rejected`) |
| `GET` | `/api/admin/benchmarks` | admin JWT |
| `GET` | `/api/notice` | public |

### Roles

| Capability | Guest | Motorist | Admin / VCDRRMO |
| --- | :---: | :---: | :---: |
| View map, forecasts, verified sightings | ✓ | ✓ | ✓ |
| Register / log in | ✓ | ✓ | ✓ |
| Submit passability sighting | — | ✓ | — |
| Verify / reject sightings | — | — | ✓ |
| Node health + model benchmark | — | — | ✓ |

---

## Model and benchmark

- **Input window:** 24 × 15-minute steps (6 h) of depth + rainfall.
- **Model:** one GRU layer, 32 hidden units, linear quantile head (12 outputs).
- **Quantiles:** parameterised as positive increments so `0 ≤ q10 ≤ q50 ≤ q90`
  holds for any input; head initialised at the Persistence baseline.
- **Loss:** mean Pinball loss.
- **Split:** whole storms only. Train on Ondoy 2009 + Habagat 2012; evaluate on
  Ulysses 2020 + Carina 2024. Windows never cross storm boundaries.
- **Baseline:** `d̂(t+h) = d(t)` with an 80% band from training-set volatility.

Committed artifact (seed 42, 350 epochs, CPU):

| Metric | Quantile-GRU | Persistence |
| --- | ---: | ---: |
| MAE | **0.275 cm** | 0.454 cm |
| RMSE | **1.028 cm** | 1.235 cm |
| 80% coverage | **78.3%** | 74.1% |
| ≥15 cm detection | 94.9% | 95.5% |
| >40 cm detection | 94.7% | 95.2% |
| Mean lead time (15 cm) | **37.2 min** | 37.1 min |

Rainfall is real Open-Meteo ERA5 data for Valenzuela. Because LGU drainage
telemetry is unavailable, depth series are generated by a documented,
calibrated linear-reservoir runoff model and labelled as such in the benchmark
provenance. No metric is hard-coded; rerun `python -m ml.train` to recompute.

See [`ml/README.md`](ml/README.md) for the full methodology.

---

## Design

The portal is built as a field instrument rather than a generic dashboard:

- warm paper and ink grounds, malachite accent, MMDA green/amber/red only for status;
- Instrument Serif display type, Inter UI type, JetBrains Mono for every number;
- the live map and forecast are the product UI, not decorative mockups;
- no synthetic metrics, placeholder charts, or sample readings — offline nodes
  show their last measurement and timestamp;
- phone layout at 320/390 px with 44 px touch targets, visible focus rings,
  skip link, labelled controls, reduced-motion support, and horizontal chart
  scrolling signposted in the copy.

---

## Repository layout

```
backend/
  app/
    api/            auth, telemetry, nodes, reports, admin
    services/       passability, weather, forecasting, model runtime
    models.py       the five tables
    main.py         app factory
  alembic/          initial migration
  tests/            phased test suite
firmware/
  node_tx/          ESP32 ultrasonic LoRa transmitter
  gateway_rx/       ESP32 LoRa receiver + Wi-Fi forwarder
  sim_node.py       software sensor
ml/
  data.py           ERA5 storm fetch + runoff series + windowing
  quantile_gru.py   model, Pinball loss, runtime
  metrics.py        MAE/RMSE/coverage/threshold/lead-time metrics
  train.py          training + held-out benchmark
  artifacts/        trained model + benchmark JSON
frontend/
  src/              React portal, Leaflet map, charts, admin desk
  tests via Vitest
docker-compose.yml
```

---

## Verification run

Executed in this repository:

| Check | Result |
| --- | --- |
| `backend/.venv/bin/pytest backend/tests -q` | **44 passed** |
| `npm run test:run` (frontend) | **12 passed** |
| `npm run build` (frontend, `tsc -b && vite build`) | **passes**, zero TypeScript errors |
| `alembic upgrade head` on a fresh SQLite DB | **passes**, five tables + indexes |
| `pio run -d firmware/node_tx` | **SUCCESS** (24.2% flash, 7.2% RAM) |
| `pio run -d firmware/gateway_rx` | **SUCCESS** (83.4% flash, 15.8% RAM) |
| End-to-end browser run | Both nodes on map, live ingestion, forecast chart, admin verify, motorist submission, no console errors, no horizontal overflow at 320/390 |

Not executed here: `docker compose up` (Docker was unavailable on the build
machine). The compose file and migration are provided; run the command above
on a Docker-enabled host before the defense.

---

## Secrets and guardrails

- `.env`, `**/secrets.h`, and local databases are git-ignored.
- Only `.env.example` and `secrets.h.example` placeholders are committed.
- No Wi-Fi password, gateway key, JWT secret, or real benchmark value is
  fabricated in code.
- Scope stays at **2 nodes**, **1-layer Quantile-GRU**, **5 tables**, **3 roles**.
- Excluded by design: native mobile apps, automated rerouting, SMS
  broadcasting, official emergency dispatch integration, and permanent
  unattended highway mounting.

## Limitations

- Hardware accuracy is validated in a graduated tabletop container, not on a
  permanently mounted highway pole.
- Depth observations for benchmark training are generated from ERA5 rainfall
  through a calibrated conceptual runoff model; replace with field-calibrated
  drainage curves when available.
- Forecasts are academic decision support and must not be treated as official
  closure orders.

## References

The specification and manuscript context are in [`SPECS.md`](SPECS.md) and
[`docs/chapters/`](docs/chapters/). Key sources include Koenker & Bassett
(1978) for quantile regression, Cho et al. (2014) for the GRU, Open-Meteo for
ERA5 rainfall, and ISO/IEC 25010:2023 for the evaluation plan.
