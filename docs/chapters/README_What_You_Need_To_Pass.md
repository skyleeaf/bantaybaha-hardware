# Proposal 08 — Simple Checklist to Pass Your Defense

This folder contains a **clean, simplified, standard OLFU-CCS Chapters 1 to 3** aligned **100% with your accepted September Title Defense (`Proposal 08`)**:

> **Approved Title:** *BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City*

Nothing in your parent folder was edited or touched.

---

## 1. How This Paper Protects You (So You Don't Overbuild)

1. **"2 to 4 nodes" → Scoped to the minimum (2 nodes):**
   Proposal 08 says *"2 to 4 solar-powered ultrasonic water-level LoRa nodes."* Chapters 1 and 3 lock the scope at **2 prototype nodes** representing two flood choke points along MacArthur Highway (Barangay Marulas and Barangay Karuhatan, Valenzuela City)—satisfying the requirement at the lowest effort.
2. **"No Rain" Limitation Built Directly Into Chapters 1 & 3 (Per Panelist Advice):**
   - **Hardware testing:** Validated in a **controlled water-container / tabletop setup** (pouring water to simulate rising/receding flood levels) because heavy rain cannot be guaranteed during the semester and mounting poles on MacArthur Highway requires LGU/DPWH permits.
   - **AI model training:** Trained and tested using **archived Valenzuela storm rainfall from Open-Meteo** paired with water-level series so your Quantile-GRU works reliably even with zero rain outside.
3. **"Quantile-GRU / ConvLSTM" → Scoped to Lightweight Quantile-GRU Only:**
   ConvLSTM is dropped (Proposal 08 listed `/` as an option). You only train a **1-layer PyTorch Quantile-GRU** predicting 15, 30, 45, and 60 minutes ahead.
4. **Clean 5-Table Database & 3 Simple User Roles:**
   - **Tables (5):** `users`, `sensor_nodes`, `water_readings`, `forecasts`, `crowd_reports`
   - **Roles (3):** `Commuter/Guest` (views map), `Registered Motorist` (submits passability confirmation), `Administrator / CDRRMO` (monitors nodes & verifies reports)

---

## 2. Minimum Checklist of What to Build

| Requirement from Proposal 08 | For Next Week (30%–50% Proposal Defense) | For Final Defense (100%) |
| :--- | :--- | :--- |
| **1. Ultrasonic LoRa Edge Nodes** | **1 tabletop ESP32 + ultrasonic sensor** in a water container sending depth (cm) to FastAPI + circuit diagram for solar/LoRa | **2 tabletop sensor nodes** with LoRa transmitter → receiver gateway + small 5V/6V solar charging module |
| **2. 15–60 Min Nowcasting Model** | Open-Meteo weather API connected + basic forecast endpoint (baseline or initial Quantile-GRU) | Trained **1-layer Quantile-GRU** showing 15, 30, 45, and 60-min depth forecast + MAE/RMSE & alert lead-time metrics |
| **3. Live Leaflet Web GIS Portal** | Working **Leaflet map** of Valenzuela showing node markers + 3 passability statuses (*Passable to Light Vehicles / Trucks Only / Submerged*) | Polished chart of historical + forecasted depth + live status refresh |
| **4. Crowdsourced Confirmations** | Simple form for motorists to submit road passability (`Passable` / `Trucks Only` / `Submerged`) saved to DB | Admin Approve/Reject toggle + approved reports shown on the Leaflet map |
| **5. Evaluation** | None required yet (methodology documented in Chapter 3) | Offline model accuracy table + ISO/IEC 25010:2023 survey (5 IT Experts + 30 End-Users) |

---

## 3. Files in This Folder

- `Chapter_1.md` — Introduction, Background, SOP, Objectives, Scope & Limitation (with the no-rain / controlled-container clause), Significance of the Study, APA 7 References.
- `Chapter_2.md` — Review of Related Literature and Studies (rewritten to support **IoT ESP32/LoRa ultrasonic sensors** + Open-Meteo + Quantile-GRU + Leaflet + Crowdsourcing).
- `Chapter_3.md` — Conceptual Framework (IPO), Simple Algorithms (including Proposal 08's exact GRU equation), System Architecture, DFD Level 0 & 1, 5-Table ERD, Use Case, Flowchart, Hardware & UI Design, SDLC, Testing & ISO/IEC 25010:2023 Evaluation, Ethical Considerations, Definition of Terms.
