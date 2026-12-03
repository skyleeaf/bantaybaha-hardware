# Implementer Agent Guide — BantayBaha Hardware & IoT Track

You are implementing **BantayBaha (Hardware / Proposal 08 Track)**: a hyperlocal IoT + AI flood nowcasting and road-level risk mapping system for **Valenzuela City (MacArthur Highway — Barangay Marulas & Barangay Karuhatan)** fusing 2 solar-backed ESP32 ultrasonic LoRa sensor nodes, Open-Meteo rainfall data, a lightweight 1-layer PyTorch Quantile-GRU, and a live Leaflet Web GIS portal.

## Authoritative Context Pointers

Read these before designing or editing the corresponding subsystem:
- [`SPECS.md`](SPECS.md) — **Primary source of truth.** Read first for hardware BOM, ESP32 ultrasonic/LoRa packet contract, 5-table PostgreSQL schema, 3-role RBAC matrix, FastAPI endpoints, 1-layer Quantile-GRU architecture, and 50% vs. 100% milestones.
- [`docs/chapters/Chapter_3.md`](docs/chapters/Chapter_3.md) — Equations, DFD/ERD/Use Case/Flowchart diagrams, controlled water-container testing protocol, and ISO/IEC 25010:2023 evaluation plan.
- [`docs/chapters/README_What_You_Need_To_Pass.md`](docs/chapters/README_What_You_Need_To_Pass.md) — Defense scoping guardrails (2 nodes, tabletop container testing, Quantile-GRU only, 5 tables, 3 roles).
- [`docs/chapters/Chapter_1.md`](docs/chapters/Chapter_1.md) — Study objectives, Valenzuela MacArthur Highway scope, and explicit exclusions.

## Target Repository Layout

Build into this clean monorepo structure:
- `firmware/node_tx/` — ESP32 + ultrasonic (`JSN-SR04T`/`HC-SR04`) + SX1278 (433 MHz) LoRa transmitter sketch (`PlatformIO` or `Arduino` + wiring diagram notes)
- `firmware/gateway_rx/` — ESP32 + SX1278 LoRa receiver gateway forwarding JSON telemetry over Wi-Fi HTTP POST to FastAPI
- `firmware/sim_node.py` — Software sensor simulator for testing ingestion & UI when physical ESP32 hardware is disconnected
- `backend/` — Python 3.11+ FastAPI service (`app/api/`, `app/models/`, `app/services/`, migrations, `tests/`)
- `ml/` — Open-Meteo ERA5 Valenzuela storm fetcher, 1-layer PyTorch Quantile-GRU (32 hidden units) + Persistence baseline training and held-out storm evaluation scripts
- `frontend/` — React + TypeScript + Tailwind CSS + Leaflet Web GIS SPA
- `docker-compose.yml` — Reproducible local stack (`postgres`, `backend`, `frontend`)

## Ordered Implementation Sequence

Execute in order. Do not start the next phase until the current phase's completion criterion is green.

### Phase 1 — Infrastructure & 5-Table PostgreSQL Schema
1. Create `docker-compose.yml` (`postgres:16`, `backend`, `frontend`) with `.dockerignore` files keeping `.env` and local state out of images.
2. Implement the exact 5 PostgreSQL tables defined in `SPECS.md` §5 (`users`, `sensor_nodes`, `water_readings`, `forecasts`, `crowd_reports`).
3. Seed `sensor_nodes` for **Node 1 (`NODE_MARULAS_01` — MacArthur Hwy, Barangay Marulas)** and **Node 2 (`NODE_KARUHATAN_02` — MacArthur Hwy, Barangay Karuhatan)** with coordinates and default `mount_height_cm`.
- **Done when:** `docker compose up -d` boots cleanly, migrations apply on a fresh DB, and `GET /api/nodes` returns both seeded nodes.

### Phase 2 — Telemetry Ingestion, Open-Meteo & ESP32 Firmware
1. Implement `POST /api/telemetry` protected by `X-Gateway-Key`, validating `node_code` and `water_depth_cm >= 0`, attaching latest Open-Meteo hourly rainfall for Valenzuela City, computing MMDA passability (`<15 cm` Passable, `15–40 cm` Trucks Only, `>40 cm` Submerged), and saving to `water_readings`.
2. Write `firmware/node_tx/` (5-ping median ultrasonic calculation `d_t = max(0, H_mount - d_air)` + SX1278 433 MHz LoRa TX) and `firmware/gateway_rx/` (LoRa RX → Wi-Fi HTTP POST with `X-Gateway-Key`). Keep Wi-Fi SSID/password and API keys in an untracked `secrets.h` (commit `secrets.h.example` only).
3. Write `firmware/sim_node.py` to replay a rising/receding water-container test against `POST /api/telemetry`.
- **Done when:** `sim_node.py` populates live readings in PostgreSQL, backend tests verify `X-Gateway-Key` enforcement and passability thresholds, and firmware compiles cleanly (or passes static syntax/config checks when PlatformIO is unavailable).

### Phase 3 — Auth, Motorist Confirmations & Admin Verification
1. Implement JWT auth (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) with salted password hashing and 3 roles (`guest`, `motorist`, `admin`).
2. Implement `POST /api/reports` (`pending` default), `GET /api/reports?status=verified`, `GET /api/admin/reports/pending`, and `PATCH /api/admin/reports/{id}/verify` (`verified`/`rejected`).
- **Done when:** Automated backend tests confirm `pending`/`rejected` reports never leak into public endpoints and only `admin` can verify or reject reports.

### Phase 4 — Lightweight 1-Layer Quantile-GRU & Storm Benchmarking
1. Fetch archived Valenzuela City storms from Open-Meteo ERA5 (e.g., Ondoy, Habagat, Ulysses, Carina) paired with documented drainage curves, split strictly by whole storm event.
2. Train the 1-layer PyTorch Quantile-GRU (32 hidden units, Pinball Loss, horizons `{15, 30, 45, 60}`, quantiles `{0.10, 0.50, 0.90}`) enforcing `0 <= q10 <= q50 <= q90`.
3. Benchmark against Persistence baseline (MAE, RMSE, alert lead-time & threshold accuracy at `15 cm` and `40 cm`, and 80% interval coverage); serve live inference on telemetry ingest and expose metrics via `GET /api/admin/benchmarks`.
- **Done when:** Tests verify monotonic nonnegative quantiles, zero split leakage, and real computed benchmark metrics in `GET /api/admin/benchmarks`.

### Phase 5 — Live Leaflet Web GIS Portal
1. Build React + TypeScript + Tailwind CSS + Leaflet portal centered on MacArthur Highway (Valenzuela City) showing Node 1 & Node 2 color-coded markers (`Green`/`Amber`/`Red`), live depth, historical + 15–60 min forecast chart, verified motorist confirmations, motorist submission modal, and Admin verification + node health view.
2. Display a visible academic decision-support notice on the portal.
- **Done when:** `npm run build` passes with zero TypeScript errors, live updates from `sim_node.py` appear on the map/charts, and zero hardcoded fake metrics exist in UI code.

## Non-Negotiable Guardrails

- **Hardware scope discipline:** Keep scope locked to 2 prototype nodes, 1-layer Quantile-GRU (no ConvLSTM), 5 DB tables, and 3 roles. Exclude native mobile apps, automated rerouting, and SMS cell-broadcasting.
- **Zero fabricated metrics or secrets:** Never commit Wi-Fi passwords, `X-Gateway-Key` values, `.env`, or fake benchmark numbers. Use `secrets.h.example` and `.env.example` with non-working placeholders only.

## Git & Fork Workflow

- Branch from `main` per phase (`feat/phase-1-db`, `feat/phase-2-firmware-ingest`, etc.).
- Run `pytest`, `npm run build`, and `git diff --staged` secret check before every commit.
- Open focused pull requests back to `main` with verification output; leave final merge approval to the repository owner.
