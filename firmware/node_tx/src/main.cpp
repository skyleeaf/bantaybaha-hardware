// BantayBaha edge node firmware.
//
// ESP32 + JSN-SR04T (or HC-SR04) + SX1278 (Ra-02, 433 MHz) + 5V/6V solar,
// TP4056 charger and 18650 cell. The node takes five ultrasonic pings,
// rejects spikes with a median, computes water depth against the mounting
// reference height, and transmits one JSON packet per cycle before entering
// deep sleep to conserve the solar battery.
//
//   d_air = v_s * dt / 2,  v_s = 0.0343 cm/us
//   d_t   = max(0, H_mount - d_air)
//
// Copy src/secrets.h.example -> src/secrets.h (git-ignored) before building.

#include <Arduino.h>
#include <ArduinoJson.h>
#include <LoRa.h>
#include <esp_sleep.h>

#include "secrets.h"

#ifndef NODE_CODE
#define NODE_CODE "NODE_MARULAS_01"
#endif
#ifndef H_MOUNT_CM
#define H_MOUNT_CM 200.0f
#endif
#ifndef LORA_FREQUENCY_HZ
#define LORA_FREQUENCY_HZ 433E6
#endif
#ifndef SLEEP_INTERVAL_SECONDS
#define SLEEP_INTERVAL_SECONDS 60
#endif

namespace {

constexpr int kTrigPin = 25;
constexpr int kEchoPin = 26;
constexpr int kLoRaSsPin = 5;
constexpr int kLoRaResetPin = 14;
constexpr int kLoRaDio0Pin = 27;
constexpr int kBatteryAdcPin = 34;

constexpr float kSpeedOfSoundCmPerUs = 0.0343f;
constexpr unsigned long kEchoTimeoutUs = 30000UL;  // ~5.1 m round trip
constexpr int kPingCount = 5;
constexpr float kBatteryDividerRatio = 2.0f;

float readDistanceCm() {
  digitalWrite(kTrigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(kTrigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(kTrigPin, LOW);

  const unsigned long durationUs = pulseIn(kEchoPin, HIGH, kEchoTimeoutUs);
  if (durationUs == 0) {
    return -1.0f;
  }
  return (durationUs * kSpeedOfSoundCmPerUs) / 2.0f;
}

float medianOfFive(float values[kPingCount]) {
  for (int i = 1; i < kPingCount; ++i) {
    const float key = values[i];
    int j = i - 1;
    while (j >= 0 && values[j] > key) {
      values[j + 1] = values[j];
      --j;
    }
    values[j + 1] = key;
  }
  return values[kPingCount / 2];
}

float readBatteryVoltage() {
  const uint32_t raw = analogRead(kBatteryAdcPin);
  return (static_cast<float>(raw) / 4095.0f) * 3.3f * kBatteryDividerRatio;
}

void startRadio() {
  LoRa.setPins(kLoRaSsPin, kLoRaResetPin, kLoRaDio0Pin);
  if (!LoRa.begin(LORA_FREQUENCY_HZ)) {
    Serial.println("LoRa init failed");
    return;
  }
  LoRa.setSpreadingFactor(9);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setTxPower(17);
  LoRa.enableCrc();
}

void sleepUntilNextCycle() {
  Serial.printf("Sleeping %u s\n", static_cast<unsigned>(SLEEP_INTERVAL_SECONDS));
  Serial.flush();
  LoRa.sleep();
  esp_deep_sleep(static_cast<uint64_t>(SLEEP_INTERVAL_SECONDS) * 1000000ULL);
}

}  // namespace

void setup() {
  Serial.begin(115200);
  delay(200);

  pinMode(kTrigPin, OUTPUT);
  pinMode(kEchoPin, INPUT);
  pinMode(kBatteryAdcPin, INPUT);
  analogReadResolution(12);

  float pings[kPingCount];
  int validPings = 0;
  for (int i = 0; i < kPingCount; ++i) {
    const float distance = readDistanceCm();
    if (distance > 0.0f && distance < (H_MOUNT_CM + 50.0f)) {
      pings[validPings++] = distance;
    }
    delay(60);
  }

  if (validPings == 0) {
    Serial.println("No valid ultrasonic echo; skipping cycle");
    sleepUntilNextCycle();
    return;
  }

  const float airGapCm = medianOfFive(pings);
  const float depthCm = max(0.0f, H_MOUNT_CM - airGapCm);

  JsonDocument packet;  // ArduinoJson 7; sized dynamically for one packet.
  packet["node_code"] = NODE_CODE;
  packet["water_depth_cm"] = roundf(depthCm * 100.0f) / 100.0f;
  packet["air_gap_cm"] = roundf(airGapCm * 100.0f) / 100.0f;
  packet["battery_v"] = roundf(readBatteryVoltage() * 100.0f) / 100.0f;

  String payload;
  serializeJson(packet, payload);
  Serial.print("LoRa payload: ");
  Serial.println(payload);

  startRadio();
  LoRa.beginPacket();
  LoRa.print(payload);
  const int result = LoRa.endPacket();
  Serial.printf("LoRa TX %s\n", result == 1 ? "ok" : "failed");

  delay(250);
  sleepUntilNextCycle();
}

void loop() {
  // Deep sleep never returns here; kept for completeness and bench testing.
  delay(1000);
}
