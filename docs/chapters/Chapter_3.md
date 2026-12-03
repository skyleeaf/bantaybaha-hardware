# Chapter 3

## 3.0 Research Design and Methodology

This chapter presents the conceptual framework, core system algorithms, hardware and software design, development methodology, research design, testing and evaluation procedures, ethical considerations, and operational and technical definitions guiding *BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City*. To ensure practical feasibility within an academic timeframe when natural heavy rainfall is absent, hardware operation is validated under controlled water-container simulations while forecasting accuracy is evaluated using archived Open-Meteo storm datasets alongside ISO/IEC 25010:2023 user and expert testing.

---

### 3.1 Conceptual Framework

BantayBaha follows the **Input–Process–Output (IPO)** model illustrating how IoT ultrasonic telemetry, meteorological API data, and crowdsourced motorist inputs are processed into live passability maps and 15-to-60-minute flood forecasts.

```mermaid
flowchart LR
    subgraph INPUT["INPUT"]
        I1["Knowledge Requirements\n- Urban IoT & flood literature\n- MMDA passability thresholds\n- Lightweight Quantile-GRU\n- ISO/IEC 25010:2023 standard"]
        I2["Data Requirements\n- Ultrasonic water-depth readings\n- Open-Meteo live & archived\n  rainfall data (Valenzuela City)\n- Motorist passability reports"]
        I3["Hardware & Software\n- 2x Solar ESP32 + Ultrasonic\n  + LoRa Nodes & Gateway\n- React, Tailwind CSS, Leaflet\n- Python, FastAPI, PyTorch, PostgreSQL"]
    end

    subgraph PROCESS["PROCESS"]
        P1["Iterative & Incremental SDLC\n1. Planning & Requirements\n2. Hardware & Database Design\n3. Prototype & Web Development\n   - Sensor Node & LoRa Ingest\n   - Quantile-GRU Nowcasting\n   - Leaflet Web GIS Portal\n   - Crowdsourced Verification\n4. Controlled Hardware Test &\n   Storm Forecast Benchmarking\n5. Alpha & Beta Evaluation\n   (ISO/IEC 25010:2023)"]
    end

    subgraph OUTPUT["OUTPUT"]
        O1["BantayBaha: Hyperlocal Flood\nNowcasting and Road-Level Risk\nMapping System for Valenzuela City\n- Live water depth & passability\n- 15, 30, 45, 60-min forecasts\n- Verified motorist confirmations"]
    end

    INPUT --> PROCESS --> OUTPUT
```

*Figure 1.* Conceptual Framework of BantayBaha.

---

### 3.2 Software Algorithm

BantayBaha uses four straightforward, lightweight algorithms across the edge sensor nodes and backend server:

#### 1. Ultrasonic Water-Depth Calculation and Median Filtering (Edge Node)

Each ESP32 ultrasonic node measures the air-gap distance $d_{\text{air}}$ (in cm) from the downward-facing ultrasonic transducer mounted at reference height $H_{\text{mount}}$ above the road/container base using acoustic time-of-flight ($d_{\text{air}} = \frac{v_s \cdot \Delta t}{2}$, where $v_s \approx 0.0343\text{ cm}/\mu\text{s}$). Water depth $d_t$ is computed as:

$$d_t = \max\!\left(0,\; H_{\text{mount}} - d_{\text{air}}\right)$$

To eliminate occasional ultrasonic echo spikes before LoRa transmission, each node takes the median of 5 consecutive pings per reading cycle.

#### 2. Lightweight Quantile-GRU Spatio-Temporal Nowcasting Algorithm

The backend fuses recent water-depth readings from the monitored choke points with hourly rainfall from the Open-Meteo API to predict continuous flood elevation at **15, 30, 45, and 60 minutes** ahead. Following the approved proposal specification, sequential temporal state updates use a compact recurrent hidden representation:

$$h_t = \sigma\!\left(W_x x_t + W_h h_{t-1} + b\right)$$

implemented in PyTorch as a single-layer **Quantile-GRU** (32 hidden units) where $x_t$ contains recent water depth and rainfall features across the monitored nodes. A linear output head maps the final hidden state to the **10th, 50th (median), and 90th percentiles** ($\tau \in \{0.10, 0.50, 0.90\}$) trained via **Pinball Loss** (Koenker & Bassett, 1978):

$$\mathcal{L}_\tau(y, \hat{y}) = \max\!\Big(\tau(y - \hat{y}),\; (\tau - 1)(y - \hat{y})\Big)$$

Model median predictions ($\hat{q}_{0.50}$) are compared against a simple **Persistence Baseline** ($\hat{d}_{t+h} = d_t$) to verify forecasting skill.

#### 3. Street Passability Status Classification

Both live measured depths and 15-to-60-minute forecasted median depths are mapped into three motorist-facing passability statuses aligned with MMDA flood gauge categories:

| Water Depth $d$ (cm) | Street Passability Status | Map Color | Operational Meaning |
| :--- | :--- | :--- | :--- |
| $0 \le d < 15\text{ cm}$ | **Passable to Light Vehicles** | Green | Safe for motorcycles, sedans, and all vehicles |
| $15 \le d \le 40\text{ cm}$ | **Trucks Only / Caution** | Amber | Gutter to half-tire deep; avoid low-clearance light vehicles |
| $d > 40\text{ cm}$ | **Submerged / Not Passable** | Red | Knee-deep and above; impassable to light traffic |

*Table 1.* Street Passability Classification Thresholds.

#### 4. Crowdsourced Motorist Passability Confirmation Workflow

Registered motorists select a monitored Valenzuela choke point, choose observed status (*Passable to Light Vehicles*, *Trucks Only*, or *Submerged*), and submit an optional note. Reports enter as `Pending` and appear publicly on the Leaflet map once marked `Verified` by an Administrator/CDRRMO user, keeping unverified submissions separate from automated sensor and AI readings.

---

### 3.3 Software Design

#### 3.3.1 System Architecture

BantayBaha uses a three-tier IoT-to-Web architecture connecting solar-backed ESP32 LoRa sensor nodes, a Python FastAPI + PyTorch backend with PostgreSQL storage, and a React + Leaflet Web GIS frontend.

```mermaid
flowchart TB
    subgraph EDGE["IoT Edge Layer (2 Choke Points)"]
        N1["Node 1 & Node 2\nSolar Panel + Li-ion Battery\nESP32 + Ultrasonic Sensor + LoRa TX"]
        GW["ESP32 LoRa Receiver Gateway\n(Wi-Fi HTTP Forwarder)"]
        N1 -->|"LoRa RF Packet"| GW
    end

    EXT["Open-Meteo Weather API\n(Live & Archived Rainfall)"]

    subgraph BACKEND["Backend & AI Layer (Python + FastAPI)"]
        INGEST["Telemetry & Weather\nIngestion API"]
        AI["Lightweight Quantile-GRU\n15-60 Min Nowcaster (PyTorch)"]
        CROWD["Motorist Report &\nAdmin Verification API"]
        DB[("PostgreSQL Database\nUsers, Nodes, Readings,\nForecasts, Reports")]
    end

    subgraph FRONTEND["Client Layer (Web Browser)"]
        WEB["React + Tailwind CSS + Leaflet Web GIS\nPassability Map, Forecast Chart & Report Form"]
    end

    GW -->|"JSON Water Depth"| INGEST
    EXT -->|"Hourly Rainfall"| INGEST
    INGEST <--> DB
    DB <--> AI
    CROWD <--> DB
    WEB <-->|"REST API"| INGEST
    WEB <-->|"Forecasts"| AI
    WEB <-->|"Submit / Verify"| CROWD
```

*Figure 2.* System Architecture of BantayBaha.

---

#### 3.3.2 Data Flow Diagram

```mermaid
flowchart LR
    SENSOR["ESP32 Ultrasonic\nLoRa Nodes"]
    METEO["Open-Meteo\nWeather API"]
    COMMUTER["Public Commuter /\nGuest"]
    MOTORIST["Registered\nMotorist"]
    ADMIN["Administrator /\nVCDRRMO"]

    SYS(("0.0\nBantayBaha\nFlood Nowcasting &\nRisk Mapping System"))

    SENSOR -->|"Water-Level Telemetry"| SYS
    METEO -->|"Precipitation Data"| SYS
    COMMUTER -->|"View Map Request"| SYS
    SYS -->|"Passability Map & 15-60m Forecast"| COMMUTER
    MOTORIST -->|"Login & Passability Confirmation"| SYS
    SYS -->|"Updated Map & Report Status"| MOTORIST
    ADMIN -->|"Verify Reports & Manage Nodes"| SYS
    SYS -->|"Node Health & Pending Reports"| ADMIN
```

*Figure 3.* Level 0 (Context) Data Flow Diagram.

```mermaid
flowchart TB
    SENSOR["ESP32 LoRa Nodes"]
    METEO["Open-Meteo API"]
    COMMUTER["Commuter / Guest"]
    MOTORIST["Registered Motorist"]
    ADMIN["Admin / VCDRRMO"]

    P1["1.0 Ingest Sensor &\nWeather Telemetry"]
    P2["2.0 Run Quantile-GRU\n15-60m Nowcasting"]
    P3["3.0 Render Leaflet Map &\nPassability Status"]
    P4["4.0 Submit & Verify\nMotorist Confirmations"]

    D1[("D1: Sensor Nodes &\nWater Readings")]
    D2[("D2: Forecasts")]
    D3[("D3: Users & Crowd Reports")]

    SENSOR -->|"Depth (cm)"| P1
    METEO -->|"Rainfall (mm)"| P1
    P1 --> D1

    D1 -->|"Recent Depth + Rain"| P2
    P2 -->|"q10, q50, q90 Forecasts"| D2

    D1 --> P3
    D2 --> P3
    D3 -->|"Verified Reports"| P3
    P3 -->|"Live Risk Map"| COMMUTER

    MOTORIST -->|"Passability Report"| P4
    ADMIN -->|"Approve / Reject"| P4
    P4 <--> D3
```

*Figure 4.* Level 1 Data Flow Diagram.

---

#### 3.3.3 Entity Relationship Diagram

To keep database management clean and maintainable, PostgreSQL is structured into **five core tables**:

```mermaid
erDiagram
    SENSOR_NODES ||--o{ WATER_READINGS : "transmits"
    SENSOR_NODES ||--o{ FORECASTS : "predicts_for"
    SENSOR_NODES ||--o{ CROWD_REPORTS : "located_at"
    USERS ||--o{ CROWD_REPORTS : "submits"

    USERS {
        int user_id PK
        string username UK
        string password_hash
        string role
        timestamp created_at
    }

    SENSOR_NODES {
        int node_id PK
        string node_code UK
        string location_name
        float latitude
        float longitude
        float mount_height_cm
        boolean is_active
    }

    WATER_READINGS {
        bigint reading_id PK
        int node_id FK
        float water_depth_cm
        float rainfall_mm
        string passability_status
        timestamp recorded_at
    }

    FORECASTS {
        bigint forecast_id PK
        int node_id FK
        int horizon_min
        float q10_cm
        float q50_cm
        float q90_cm
        string predicted_status
        timestamp issued_at
    }

    CROWD_REPORTS {
        int report_id PK
        int node_id FK
        int user_id FK
        string reported_status
        string remarks
        string verification_status
        timestamp created_at
    }
```

*Figure 5.* Entity Relationship Diagram (ERD) of BantayBaha.

---

#### 3.3.4 Use Case Diagram

```mermaid
flowchart LR
    GUEST(["Commuter / Guest"])
    MOTORIST(["Registered Motorist"])
    ADMIN(["Administrator / VCDRRMO"])

    subgraph SYS["BantayBaha Web GIS Portal"]
        UC1("View Valenzuela Flood Map &\nPassability Status")
        UC2("View 15-60 Min Flood\nDepth Forecasts")
        UC3("View Verified Motorist\nConfirmations")
        UC4("Register & Log In")
        UC5("Submit Road Passability\nConfirmation")
        UC6("Verify / Reject Pending\nMotorist Reports")
        UC7("Monitor IoT Sensor Nodes &\nForecast Metrics")
    end

    GUEST --> UC1
    GUEST --> UC2
    GUEST --> UC3
    GUEST --> UC4

    MOTORIST --> UC1
    MOTORIST --> UC2
    MOTORIST --> UC3
    MOTORIST --> UC4
    MOTORIST --> UC5

    ADMIN --> UC1
    ADMIN --> UC4
    ADMIN --> UC6
    ADMIN --> UC7
```

*Figure 6.* Use Case Diagram of BantayBaha.

---

#### 3.3.5 Programming Design Tool

```mermaid
flowchart TD
    START(["Start"]) --> READ["ESP32 Ultrasonic Nodes Measure Distance\nCompute Water Depth & Send via LoRa"]
    READ --> GW["Gateway Posts Depth to FastAPI\nBackend Fetches Open-Meteo Rainfall"]
    GW --> STORE["Save Water Depth & Classify Status\n(Passable / Trucks Only / Submerged)"]
    STORE --> GRU["Run Lightweight Quantile-GRU\nGenerate 15, 30, 45, 60-Min Forecasts"]
    GRU --> MAP["Render Leaflet Web GIS Map,\nPassability Badges & Forecast Chart"]
    MAP --> USER{"User Action?"}
    USER -->|"Guest Views Map"| MAP
    USER -->|"Motorist Submits Report"| PEND["Save Report as Pending"]
    PEND --> ADMIN_CHK{"Admin Verifies?"}
    ADMIN_CHK -->|"Approved"| PUB["Display Verified Badge on Map"]
    ADMIN_CHK -->|"Rejected"| HIDE["Keep Hidden from Public Map"]
    PUB --> MAP
    HIDE --> MAP
    USER -->|"Exit"| END(["End"])
```

*Figure 7.* System Flowchart of BantayBaha.

---

#### 3.3.6 Hardware Prototype and Product UI Design

* **IoT Edge Node Components (Per Node):** ESP32 microcontroller, waterproof/ultrasonic distance sensor (JSN-SR04T or HC-SR04 for benchtop container validation), SX1278 (Ra-02 433 MHz) LoRa transceiver, 5V/6V mini solar panel, TP4056 charging module, and 18650 Li-ion rechargeable battery housed in a compact weather-resistant enclosure. An ESP32 + SX1278 connected to Wi-Fi serves as the receiver gateway.
* **Web GIS Interface:** Built with React, Tailwind CSS, and Leaflet featuring (1) an interactive Valenzuela City map showing Node 1 (MacArthur Hwy – Marulas) and Node 2 (MacArthur Hwy – Karuhatan) color-coded Green/Amber/Red, (2) a 15–60 minute forecast trend card, (3) a motorist passability submission modal, and (4) an Admin verification table.

```text
+----------------------------------------------------------------------------+
| [BantayBaha] Valenzuela Flood Nowcasting & Risk Map     [Log In] [Report+] |
+--------------------------+-------------------------------------------------+
| MONITORED CHOKE POINTS   |  LEAFLET LIVE MAP (Valenzuela — MacArthur Hwy)  |
|                          |                                                 |
| [● AMBER] Node 1: Marulas|       [Node 2: Karuhatan ● GREEN 6 cm]          |
|   Depth: 24.0 cm         |                  |  (MacArthur Hwy)             |
|   Status: TRUCKS ONLY    |       [Node 1: Marulas   ● AMBER 24 cm]         |
|   +30m Est: 31.5 cm      |                                                 |
|                          +-------------------------------------------------+
| [● GREEN] Node 2: Karuh. |  NODE 1 FORECAST (15 - 60 MIN AHEAD)            |
|   Depth: 6.0 cm          |  Now: 24 cm | +15m: 28 cm | +30m: 31 cm (Amber) |
|   Status: PASSABLE       |  +45m: 35 cm | +60m: 38 cm (90th pct: 43 cm)    |
|                          |  Verified Motorist Reports: "Slow for sedans"   |
+--------------------------+-------------------------------------------------+
```

*Figure 8.* Web GIS Portal Wireframe Overview.

---

### 3.4 Software Development

BantayBaha adopts the **Iterative and Incremental Development Model** so the team can assemble and test a single sensor node and core Leaflet map early, then incrementally add the second LoRa node, Quantile-GRU forecasting model, and motorist report verification.

1. **Planning and Requirements:** Selecting two representative flood choke points along MacArthur Highway (Marulas and Karuhatan), procuring ESP32/ultrasonic/LoRa/solar components, and gathering archived Valenzuela storm rainfall via Open-Meteo.
2. **Hardware and Database Design:** Designing the ESP32 node wiring schematic, five-table PostgreSQL database schema, and Leaflet UI layout.
3. **Iterative Development:** (Iteration 1) Tabletop ESP32 ultrasonic sensor + FastAPI ingestion + Leaflet map; (Iteration 2) LoRa transceiver link, solar battery circuit, and Open-Meteo integration; (Iteration 3) PyTorch Quantile-GRU training and 15–60 min forecast chart; (Iteration 4) Motorist confirmation form and Admin verification panel.
4. **Testing and Benchmarking:** Conducting controlled water-container accuracy and LoRa transmission tests alongside held-out storm forecast evaluation (MAE, RMSE, alert lead-time accuracy).
5. **User Evaluation:** Conducting Alpha Testing (IT Experts) and Beta Testing (Valenzuela motorists/commuters) using ISO/IEC 25010:2023.
6. **Deployment:** Hosting the web application and gateway demo environment for evaluation and defense presentation.

---

### 3.5 Research Design

This study uses a **Developmental and Quantitative Descriptive Research Design**, combining IoT + AI prototype engineering with quantitative sensor/model testing and a 5-point Likert software evaluation based on ISO/IEC 25010:2023.

#### 3.5.1 Sampling and Population

Using **purposive sampling**, **5 IT/Computer Science experts** conduct Alpha Testing, and **30 Valenzuela City motorists, commuters, and residents** (following Roscoe’s Rule of Thumb, minimum $n = 30$; Memon et al., 2020) conduct Beta Testing, for a total of **35 respondents**.

| Respondent Group | Sampling Technique | Sample Size | Phase |
| :--- | :--- | :---: | :--- |
| IT / CCS Experts | Purposive Sampling | 5 | Alpha Testing |
| Valenzuela City Motorists, Commuters & Residents | Purposive Sampling | 30 | Beta Testing |
| **Total** | | **35** | |

*Table 2.* Respondents of the Study.

#### 3.5.2 Research Locale

The study is situated in **Valenzuela City** focusing on the **MacArthur Highway corridor (Barangay Marulas and Barangay Karuhatan)**. Controlled hardware prototyping and Alpha Testing take place at **Our Lady of Fatima University – Valenzuela Campus**, while Beta Testing is conducted with Valenzuela commuters and motorists on-site or via mobile/desktop browsers.

#### 3.5.3 Testing Procedure

1. **Controlled Container Hardware Testing:** Because live street flooding is absent during dry/El Niño periods, the two ESP32 ultrasonic LoRa nodes are mounted above graduated water containers. Water is incrementally added and drained across the three passability bands ($< 15\text{ cm}$, $15\text{–}40\text{ cm}$, $> 40\text{ cm}$) to verify ruler-vs.-ultrasonic depth accuracy and LoRa-to-web latency.
2. **Forecasting Model Benchmarking:** Archived Valenzuela storm rainfall events from Open-Meteo (e.g., Ondoy, Habagat, Ulysses, Carina) paired with documented drainage water-level curves are split by storm event into training and held-out test storms to evaluate 15-, 30-, 45-, and 60-minute Quantile-GRU forecasts against the Persistence baseline.
3. **Alpha and Beta Software Testing:** Five IT experts and 30 end-users interact with the live Leaflet portal, inspect node telemetry and 15–60 min forecasts, test motorist report submission/verification, and complete the ISO/IEC 25010:2023 survey.

#### 3.5.4 Evaluation Procedure

##### A. Sensor & Forecasting Accuracy Metrics
1. **Mean Absolute Error (MAE, cm):** $\text{MAE} = \frac{1}{n}\sum_{i=1}^{n}|y_i - \hat{y}_i|$
2. **Root Mean Square Error (RMSE, cm):** $\text{RMSE} = \sqrt{\frac{1}{n}\sum_{i=1}^{n}(y_i - \hat{y}_i)^2}$
3. **Alert Lead-Time & Threshold Accuracy:** Percentage of threshold crossings ($\ge 15\text{ cm}$ *Trucks Only* and $> 40\text{ cm}$ *Submerged*) correctly predicted 15 to 60 minutes in advance, alongside 10th–90th percentile interval coverage.

##### B. Software Quality Evaluation (ISO/IEC 25010:2023)
Respondents evaluate **Functional Suitability**, **Performance Efficiency**, and **Interaction Capability** (both Alpha and Beta), plus **Reliability** and **Security** (IT Experts in Alpha) on a 5-point Likert scale summarized via the **Weighted Mean**:

$$\text{Weighted Mean} = \frac{\sum (f \cdot w)}{N}$$

| Scale | Mean Range | Descriptive Rating |
| :---: | :---: | :--- |
| 5 | 4.50 – 5.00 | Highly Acceptable |
| 4 | 3.50 – 4.49 | Very Acceptable |
| 3 | 2.50 – 3.49 | Acceptable |
| 2 | 1.50 – 2.49 | Moderately Acceptable |
| 1 | 1.00 – 1.49 | Unacceptable |

*Table 3.* Five-Point Likert Scale Interpretation.

---

### 3.6 Ethical Consideration

In compliance with the **Data Privacy Act of 2012 (Republic Act No. 10173)**, informed consent is obtained from all 35 evaluators prior to Alpha and Beta Testing. Participation is voluntary, passwords are stored as cryptographic hashes, and survey responses are reported anonymously in aggregate form. A visible notice on the web portal informs users that prototype readings and forecasts are academic decision-support outputs rather than official government road-closure orders.

---

## Definition of Terms

### Operational Terms

* **Alert Lead-Time Accuracy** – The accuracy with which BantayBaha predicts road passability threshold crossings (*Trucks Only* at $15\text{ cm}$ and *Submerged* at $40\text{ cm}$) 15 to 60 minutes ahead of occurrence.
* **Controlled Water-Container Test** – The benchtop validation procedure using graduated water containers to test ultrasonic water-depth accuracy and LoRa wireless transmission when natural street flooding is unavailable.
* **Crowdsourced Motorist Confirmation** – A road passability report submitted by a registered motorist and verified by an administrator before appearing on the public map.
* **Flood Choke Point** – A low-lying road segment along MacArthur Highway in Valenzuela City prone to rapid water accumulation during heavy rain.
* **Street Passability Status** – Classification of road water depth into *Passable to Light Vehicles* ($< 15\text{ cm}$), *Trucks Only / Caution* ($15\text{–}40\text{ cm}$), or *Submerged / Not Passable* ($> 40\text{ cm}$).

### Technical Terms

* **ESP32** – A low-power 32-bit microcontroller used to read ultrasonic distance sensors on edge nodes and forward received LoRa packets to the backend API.
* **FastAPI** – A Python web framework hosting BantayBaha’s telemetry ingestion, forecasting, and crowdsourced reporting REST endpoints.
* **ISO/IEC 25010:2023** – The international SQuaRE standard used to evaluate software quality across functional suitability, performance efficiency, interaction capability, reliability, and security.
* **Leaflet** – An open-source JavaScript library used to render Valenzuela City interactive road risk maps and sensor markers.
* **LoRa (Long Range)** – A low-power radio frequency modulation technology enabling wireless telemetry transmission from ultrasonic edge nodes to the receiver gateway.
* **Open-Meteo API** – An open meteorological REST API providing real-time and archived ERA5 hourly precipitation data for Valenzuela City coordinates.
* **Quantile-GRU** – A lightweight Gated Recurrent Unit neural network trained with Pinball Loss to forecast 10th, 50th, and 90th percentile water depths 15 to 60 minutes ahead.
* **Ultrasonic Sensor** – An acoustic time-of-flight distance sensor mounted above the water surface to measure water depth in centimeters without direct mechanical floaters.

---

## References

Cho, K., van Merriënboer, B., Gulcehre, C., Bahdanau, D., Bougares, F., Schwenk, H., & Bengio, Y. (2014). Learning phrase representations using RNN encoder–decoder for statistical machine translation. In *Proceedings of the 2014 Conference on Empirical Methods in Natural Language Processing (EMNLP)* (pp. 1724–1734). Association for Computational Linguistics. https://doi.org/10.3115/v1/D14-1179

Hyndman, R. J., & Athanasopoulos, G. (2021). *Forecasting: Principles and practice* (3rd ed.). OTexts. https://otexts.com/fpp3/

International Organization for Standardization & International Electrotechnical Commission. (2023). *Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model* (ISO/IEC Standard No. 25010:2023). https://www.iso.org/standard/78176.html

Koenker, R., & Bassett, G., Jr. (1978). Regression quantiles. *Econometrica*, *46*(1), 33–50. https://doi.org/10.2307/1913643

Memon, M. A., Ting, H., Cheah, J.-H., Thurasamy, R., Chuah, F., & Cham, T. H. (2020). Sample size for survey research: Review and recommendations. *Journal of Applied Structural Equation Modeling*, *4*(2), i–xx. https://doi.org/10.47263/JASEM.4(2)01

Open-Meteo. (n.d.). *Weather forecast and historical weather API*. https://open-meteo.com/en/docs

Pasche, O. C., & Engelke, S. (2024). Neural networks for extreme quantile regression with an application to forecasting of flood risk. *The Annals of Applied Statistics*, *18*(4), 2818–2839. https://doi.org/10.1214/24-aoas1907

Republic Act No. 10173. (2012). *Data Privacy Act of 2012*. Official Gazette of the Republic of the Philippines. https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173/
