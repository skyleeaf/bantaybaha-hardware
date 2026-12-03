# BantayBaha — Hardware & IoT System Specification (`SPECS.md`)

**Project Title:** *BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City* (Proposal 08 — IoT Edge + AI + Web GIS Track)  
**Source Alignment:** Derived directly from [`docs/chapters/Chapter_1.md`](docs/chapters/Chapter_1.md), [`docs/chapters/Chapter_2.md`](docs/chapters/Chapter_2.md), [`docs/chapters/Chapter_3.md`](docs/chapters/Chapter_3.md), and [`docs/chapters/README_What_You_Need_To_Pass.md`](docs/chapters/README_What_You_Need_To_Pass.md)  
**Study Area:** Two representative flood choke points along **MacArthur Highway, Valenzuela City** — **Node 1 (Barangay Marulas)** and **Node 2 (Barangay Karuhatan)**

---

## 1. Scope & Non-Goals

### 1.1 In Scope
- **IoT Edge Sensor Nodes (2 Prototype Units):** Solar-backed **ESP32** + waterproof/benchtop **ultrasonic distance sensor** (`JSN-SR04T` or `HC-SR04`) + **SX1278 (Ra-02 433 MHz) LoRa transceiver** + 5V/6V mini solar panel + `TP4056` charging module + `18650` Li-ion rechargeable battery.
- **LoRa Receiver Gateway (1 Unit):** **ESP32 + SX1278 (433 MHz)** connected to Wi-Fi that receives LoRa telemetry packets from Nodes 1 & 2 and forwards JSON water-depth readings to FastAPI over HTTP.
- **Controlled Water-Container Validation:** Because heavy rainfall is not guaranteed during the semester and permanent roadside pole mounting requires LGU/DPWH permits, hardware depth accuracy and LoRa transmission are validated in a **graduated tabletop water container** across all three passability depth bands.
- **15–60 Min Quantile-GRU Nowcasting:** Lightweight **1-layer PyTorch Quantile-GRU** (32 hidden units) fusing water-depth series and **Open-Meteo Weather API** rainfall (live + archived Valenzuela ERA5 storm data for training/benchmarking) to output 10th, 50th, and 90th percentile depth forecasts at **15, 30, 45, and 60 minutes** ahead, compared against a **Persistence baseline**.
- **Live Leaflet Web GIS Portal:** Responsive React + TypeScript + Tailwind CSS + Leaflet map showing Node 1 (Marulas) and Node 2 (Karuhatan), real-time depth, 15–60 min forecast trends, passability badges, and verified motorist confirmations.
- **Crowdsourced Motorist Confirmations:** Registered motorists submit road passability status (`Passable to Light Vehicles`, `Trucks Only`, `Submerged`) as `Pending`; Administrator/VCDRRMO marks them `Verified` or `Rejected`.

### 1.2 Explicit Non-Goals (Do Not Build)
- No ConvLSTM (scoped strictly to lightweight 1-layer Quantile-GRU).
- No permanent unattended highway pole installation.
- No native iOS/Android mobile apps (responsive web browser only).
- No automated vehicle rerouting, SMS cell-broadcasting, or official emergency dispatch integration.

### 1.3 Mandatory Prototype Notice
- Display a visible academic prototype notice on the web portal clarifying that sensor readings and forecasts are academic decision-support outputs rather than official government road-closure orders.

---

## 2. Technology Stack & Architecture

| Tier | Components / Stack | Responsibilities |
| :--- | :--- | :--- |
| **IoT Edge Layer** | 2x ESP32 + JSN-SR04T/HC-SR04 + SX1278 (433 MHz) + 5V/6V Solar + TP4056 + 18650; 1x ESP32 + SX1278 Wi-Fi Gateway | Measure air-gap distance, compute median-filtered water depth (cm), transmit LoRa RF packet, forward JSON over Wi-Fi HTTP POST to FastAPI |
| **External Weather** | Open-Meteo Weather & Historical Archive API | Live hourly rainfall for Valenzuela City + archived historical storms (Ondoy, Habagat, Ulysses, Carina) for model training & benchmarking |
| **Backend & AI Layer** | Python, FastAPI, PyTorch, PostgreSQL | Authenticated telemetry ingestion, Open-Meteo sync, 1-layer Quantile-GRU inference, motorist confirmation & admin verification REST API, 5-table DB |
| **Client Layer** | React, TypeScript, Tailwind CSS, Leaflet | Live Valenzuela MacArthur Hwy passability map, 15–60 min forecast chart, motorist confirmation form, Admin verification & node health panel |
| **Packaging** | Docker Compose (Backend + Frontend + PostgreSQL) + PlatformIO/Arduino (`firmware/`) | Reproducible local demo stack + versioned ESP32 firmware |

---

## 3. User Roles & Access Control (3 Roles)

| Capability | Commuter / Guest | Registered Motorist | Administrator / VCDRRMO |
| :--- | :---: | :---: | :---: |
| View live Leaflet flood map & node passability status | Yes | Yes | Yes |
| View 15–60 min Quantile-GRU depth forecasts & charts | Yes | Yes | Yes |
| View `Verified` motorist confirmations | Yes | Yes | Yes |
| Register & Log In (JWT + salted password hash) | Yes | Yes | Yes |
| Submit road passability confirmation (`Pending`) | No | Yes | No |
| Verify / Reject pending motorist confirmations | No | No | Yes |
| Monitor IoT sensor node health & forecast benchmark metrics | No | No | Yes |

---

## 4. Core Hardware, Signal & AI Algorithms

### 4.1 Ultrasonic Water-Depth & Median Filter (ESP32 Edge Node)
- Acoustic time-of-flight air gap: $d_{\text{air}} = \frac{v_s \cdot \Delta t}{2}$ where $v_s \approx 0.0343\text{ cm}/\mu\text{s}$.
- Water depth from mounting reference height $H_{\text{mount}}$ (cm):
  $$d_t = \max\!\left(0,\; H_{\text{mount}} - d_{\text{air}}\right)$$
- **Spike rejection:** Take the **median of 5 consecutive ultrasonic pings** per reading cycle before transmitting via LoRa.
- **LoRa Packet Payload (JSON or compact CSV forwarded as JSON by Gateway):**
  `{"node_code": "NODE_MARULAS_01", "water_depth_cm": 18.5, "air_gap_cm": 41.5, "rssi": -68, "battery_v": 3.95}`

### 4.2 Lightweight Quantile-GRU Nowcasting & Baseline
- **Architecture:** Single-layer PyTorch **Quantile-GRU** (**32 hidden units**) ingesting recent water-depth series and Open-Meteo rainfall features across monitored nodes.
- **Horizons:** $h \in \{15, 30, 45, 60\}$ minutes ahead.
- **Quantiles:** $\tau \in \{0.10, 0.50, 0.90\}$ trained via **Pinball Loss**:
  $$\mathcal{L}_\tau(y, \hat{y}) = \max\!\big(\tau(y - \hat{y}),\; (\tau - 1)(y - \hat{y})\big)$$
- Enforce nonnegativity and monotonic quantile ordering ($0 \le \hat{q}_{0.10} \le \hat{q}_{0.50} \le \hat{q}_{0.90}$).
- **Baseline:** Compare median ($\hat{q}_{0.50}$) against **Persistence Baseline** ($\hat{d}_{t+h} = d_t$).
- **Training Data:** Archived Valenzuela City storm rainfall from Open-Meteo ERA5 (e.g., Ondoy, Habagat, Ulysses, Carina) paired with documented drainage accumulation series, split strictly by whole storm event into train and held-out test storms.

### 4.3 Street Passability Classification Thresholds (MMDA-Aligned)

| Water Depth $d$ (cm) | Street Passability Status | Map Color | Operational Meaning |
| :--- | :--- | :--- | :--- |
| $0 \le d < 15\text{ cm}$ | **Passable to Light Vehicles** | **Green** | Safe for motorcycles, sedans, and all vehicles |
| $15 \le d \le 40\text{ cm}$ | **Trucks Only / Caution** | **Amber** | Gutter to half-tire deep; avoid low-clearance light vehicles |
| $d > 40\text{ cm}$ | **Submerged / Not Passable** | **Red** | Knee-deep and above; impassable to light traffic |

---

## 5. Database Schema (PostgreSQL — 5 Tables)

1. **`users`**: `user_id` (PK, INT), `username` (UK, VARCHAR), `password_hash` (VARCHAR), `role` (VARCHAR: `motorist`|`admin`), `created_at` (TIMESTAMP)
2. **`sensor_nodes`**: `node_id` (PK, INT), `node_code` (UK, VARCHAR), `location_name` (VARCHAR), `latitude` (FLOAT), `longitude` (FLOAT), `mount_height_cm` (FLOAT), `is_active` (BOOLEAN)
3. **`water_readings`**: `reading_id` (PK, BIGINT), `node_id` (FK → `sensor_nodes`), `water_depth_cm` (FLOAT), `rainfall_mm` (FLOAT), `passability_status` (VARCHAR), `recorded_at` (TIMESTAMP)
4. **`forecasts`**: `forecast_id` (PK, BIGINT), `node_id` (FK → `sensor_nodes`), `horizon_min` (INT: `15`|`30`|`45`|`60`), `q10_cm` (FLOAT), `q50_cm` (FLOAT), `q90_cm` (FLOAT), `predicted_status` (VARCHAR), `issued_at` (TIMESTAMP)
5. **`crowd_reports`**: `report_id` (PK, INT), `node_id` (FK → `sensor_nodes`), `user_id` (FK → `users`), `reported_status` (VARCHAR), `remarks` (TEXT, nullable), `verification_status` (VARCHAR: `pending`|`verified`|`rejected`), `created_at` (TIMESTAMP)

---

## 6. REST API Contract (FastAPI)

| Domain | Method & Endpoint | Auth / Role | Purpose |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Public / JWT | Register motorist, login, inspect role |
| **IoT Ingest** | `POST /api/telemetry` | Gateway API Key (`X-Gateway-Key`) | Ingest median-filtered water depth from ESP32 gateway, attach Open-Meteo rainfall, classify status, trigger forecast |
| **Public Map** | `GET /api/nodes` | Public | List Node 1 (Marulas) & Node 2 (Karuhatan) coords, latest depth, passability status, online/last-seen timestamp |
| **Public Map** | `GET /api/nodes/{id}/readings` | Public | Recent historical water depth series for charts |
| **Public Map** | `GET /api/nodes/{id}/forecasts` | Public | Latest 15/30/45/60-min `q10`/`q50`/`q90` & predicted passability |
| **Reports** | `GET /api/reports?status=verified` | Public | List `Verified` motorist confirmations for map display |
| **Reports** | `POST /api/reports` | Motorist (JWT) | Submit passability confirmation (saved as `pending`) |
| **Admin** | `GET /api/admin/reports/pending` | Admin (JWT) | List pending motorist reports |
| **Admin** | `PATCH /api/admin/reports/{id}/verify` | Admin (JWT) | Mark report `verified` or `rejected` |
| **Admin** | `GET /api/admin/benchmarks` | Admin (JWT) | View offline storm MAE, RMSE, alert lead-time & threshold accuracy |

---

## 7. Firmware & Hardware Validation Plan

- **`firmware/node_tx/`:** ESP32 Arduino/PlatformIO sketch for Node 1 & Node 2 (5-ping median ultrasonic calculation, `H_mount` calibration constant, SX1278 433 MHz LoRa transmit, deep-sleep/solar power-saving loop).
- **`firmware/gateway_rx/`:** ESP32 Arduino/PlatformIO sketch receiving SX1278 433 MHz LoRa packets and posting JSON payloads over Wi-Fi to `POST /api/telemetry` with `X-Gateway-Key` header.
- **`firmware/sim_node.py`:** Optional tabletop/CI software simulator script sending synthetic rising/receding container readings to `POST /api/telemetry` so backend & frontend can be tested end-to-end even when physical hardware is disconnected.
- **Validation Metrics:**
  - Hardware: Ruler vs. ultrasonic MAE/RMSE across `<15 cm`, `15–40 cm`, and `>40 cm` in graduated water container + LoRa packet delivery rate & latency.
  - AI Model: Held-out storm MAE, RMSE, alert lead-time & threshold-crossing accuracy ($\ge 15\text{ cm}$ and $> 40\text{ cm}$), and 80% interval coverage vs. Persistence baseline.
  - Software Quality: ISO/IEC 25010:2023 (5 IT Experts Alpha + 30 Valenzuela End-Users Beta, 5-point Likert Weighted Mean).

---

## 8. Delivery Milestones (50% vs. 100%)

| Milestone | Deliverables |
| :--- | :--- |
| **30%–50% Proposal Defense** | 1 tabletop ESP32 + ultrasonic sensor posting depth (cm) to FastAPI + solar/LoRa wiring schematic, Open-Meteo connected, baseline/initial forecast endpoint, working Leaflet map of Valenzuela (Node 1 & Node 2 markers + 3 passability colors), motorist submission form saved to DB |
| **100% Final Defense** | 2 tabletop solar-backed ESP32 + ultrasonic + SX1278 LoRa nodes → receiver gateway, trained 1-layer Quantile-GRU (15–60 min) with real held-out storm MAE/RMSE/alert lead-time metrics, polished historical + forecast Leaflet UI, Admin Verify/Reject panel, and completed ISO/IEC 25010:2023 survey |
