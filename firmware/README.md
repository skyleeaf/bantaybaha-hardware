# BantayBaha firmware

Two Arduino/PlatformIO sketches for the ESP32 + ultrasonic + SX1278 prototype,
plus the software sensor simulator used for CI and tabletop demonstrations.

```
firmware/
├── node_tx/        Edge node: 5-ping median depth -> LoRa JSON TX -> deep sleep
├── gateway_rx/     Receiver: LoRa RX -> add RSSI -> Wi-Fi POST /api/telemetry
└── sim_node.py     Software sensor: rising/receding container profile -> API
```

## Hardware per edge node

| Component | Notes |
| --- | --- |
| ESP32 DevKit (30-pin or 38-pin) | 3.3 V logic |
| JSN-SR04T waterproof ultrasonic **or** HC-SR04 | JSN-SR04T is preferred for the enclosure; HC-SR04 for the benchtop container |
| SX1278 / Ra-02 433 MHz LoRa | 3.3 V only; antenna must be connected before transmitting |
| 5 V or 6 V mini solar panel | Sized for the sleep duty cycle |
| TP4056 charging module | Use the protected variant with load-sharing output |
| 18650 Li-ion cell | Protected cell recommended |
| Weather-resistant enclosure | Transducer faces down, away from standing water |

### Wiring (ESP32 DevKit)

| Signal | ESP32 pin |
| --- | --- |
| Ultrasonic TRIG | GPIO 25 |
| Ultrasonic ECHO | GPIO 26 |
| SX1278 SCK | GPIO 18 (VSPI SCK) |
| SX1278 MISO | GPIO 19 |
| SX1278 MOSI | GPIO 23 |
| SX1278 NSS | GPIO 5 |
| SX1278 RESET | GPIO 14 |
| SX1278 DIO0 | GPIO 27 |
| Battery divider | GPIO 34 (ADC1), 2:1 divider from the 18650 rail |
| Solar / charger output | TP4056 OUT+ to 3.3 V regulator input; common ground |

The gateway uses the same LoRa pin map and the ESP32's built-in Wi-Fi. It does
not use the ultrasonic pins or battery divider.

## Build and flash

```bash
cp firmware/node_tx/src/secrets.h.example firmware/node_tx/src/secrets.h
cp firmware/gateway_rx/src/secrets.h.example firmware/gateway_rx/src/secrets.h
# edit both secrets.h files — they are git-ignored

pio run -d firmware/node_tx -t upload
pio run -d firmware/gateway_rx -t upload
```

`secrets.h` is excluded by the repository `.gitignore`; only the `.example`
files are committed.

Both sketches compile with PlatformIO 6.2.0, ESP32 Arduino core, `sandeepmistry/LoRa@0.8.0`
and `bblanchon/ArduinoJson@7.x` in this repository:

- node_tx: 24.2% flash, 7.2% RAM
- gateway_rx: 83.4% flash, 15.8% RAM

## Edge algorithm

1. Take five ultrasonic pings (`pulseIn`, 30 ms timeout).
2. Discard failed echoes; if no valid echo, skip the cycle.
3. Sort the valid pings and take the median.
4. `d_air = duration_us × 0.0343 / 2` cm.
5. `depth = max(0, H_mount_cm − d_air)`.
6. Transmit JSON over LoRa, then deep-sleep for `SLEEP_INTERVAL_SECONDS`.

### LoRa packet (node -> gateway)

```json
{
  "node_code": "NODE_MARULAS_01",
  "water_depth_cm": 18.5,
  "air_gap_cm": 181.5,
  "battery_v": 3.95
}
```

The gateway adds `rssi` and posts the same object:

```http
POST /api/telemetry
Content-Type: application/json
X-Gateway-Key: <GATEWAY_API_KEY>
```

```json
{
  "node_code": "NODE_MARULAS_01",
  "water_depth_cm": 18.5,
  "air_gap_cm": 181.5,
  "battery_v": 3.95,
  "rssi": -68
}
```

## Calibration and tabletop validation

1. Measure `H_mount_cm` from the transducer face to the container base and set
   it in `secrets.h`.
2. Fill a graduated container through `< 15 cm`, `15–40 cm`, and `> 40 cm`.
3. Record ruler depth and the median ultrasonic depth at each step. Compute
   MAE and RMSE per band.
4. Note LoRa packet delivery rate and receive-to-ingest latency.
5. Keep the antenna connected; transmitting without one can damage the SX1278.

Radio use is subject to Philippine NTC rules. The 433 MHz ISM band is used at
low power for this academic prototype; confirm local regulatory limits before
any public deployment.

## Software simulator

When the hardware is disconnected, `sim_node.py` replays a triangular fill and
drain curve into the real ingestion endpoint:

```bash
GATEWAY_API_KEY=your-key python firmware/sim_node.py \
  --url http://localhost:8000 \
  --node NODE_MARULAS_01 \
  --peak 55 --duration 180 --interval 5 --speed 8
```

This is what the portal's development dataset uses; every displayed depth
still travels through the same authenticated ingestion path as a physical
packet.
