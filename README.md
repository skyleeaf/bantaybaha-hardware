# BantayBaha — Hardware & IoT Track (Proposal 08)

**Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City**

An IoT + AI + Web GIS prototype fusing **2 solar-backed ESP32 ultrasonic LoRa edge sensor nodes** (representing MacArthur Highway flood choke points in Barangay Marulas and Barangay Karuhatan), **Open-Meteo weather data**, a lightweight **1-layer PyTorch Quantile-GRU** (15–60 minute depth nowcasting), and **administrator-verified motorist passability confirmations** on a live **React + Leaflet** web map.

> **Prototype Notice:** Hardware accuracy is validated in controlled water-container simulations, and displayed forecasts are academic decision-support outputs rather than official government road-closure orders.

## Start Here
- **Implementer Agent Runbook:** [`AGENT.md`](AGENT.md)
- **System Specification:** [`SPECS.md`](SPECS.md)
- **Manuscript Chapters & Checklist:** [`docs/chapters/`](docs/chapters/)

## Stack
- **Edge Hardware:** 2x ESP32 + Ultrasonic (`JSN-SR04T`/`HC-SR04`) + SX1278 (Ra-02 433 MHz) LoRa + 5V/6V Solar + TP4056 + 18650 Li-ion; 1x ESP32 LoRa Wi-Fi Receiver Gateway
- **Backend & AI:** Python, FastAPI, PyTorch (1-layer Quantile-GRU, 32 hidden units), PostgreSQL (5 tables)
- **Frontend:** React, TypeScript, Tailwind CSS, Leaflet
- **Weather API:** Open-Meteo (live & archived Valenzuela rainfall)
