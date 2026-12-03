// BantayBaha receiver gateway firmware.
//
// ESP32 + SX1278 (Ra-02, 433 MHz) listens for JSON telemetry from the two
// ultrasonic nodes, adds the LoRa RSSI measured at the receiver, and forwards
// the packet to FastAPI over Wi-Fi:
//
//   POST /api/telemetry
//   X-Gateway-Key: <GATEWAY_API_KEY>
//
// The gateway never writes to the database directly and never holds the
// JWT secret. Copy src/secrets.h.example -> src/secrets.h (git-ignored).

#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <LoRa.h>
#include <WiFi.h>

#include "secrets.h"

namespace {

constexpr int kLoRaSsPin = 5;
constexpr int kLoRaResetPin = 14;
constexpr int kLoRaDio0Pin = 27;
constexpr unsigned long kWifiRetryMs = 15000;
constexpr size_t kMaxPacketBytes = 512;

unsigned long lastWifiAttemptMs = 0;

void startRadio() {
  LoRa.setPins(kLoRaSsPin, kLoRaResetPin, kLoRaDio0Pin);
  if (!LoRa.begin(433E6)) {
    Serial.println("LoRa init failed; check SX1278 wiring");
    while (true) {
      delay(5000);
    }
  }
  LoRa.setSpreadingFactor(9);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.enableCrc();
  Serial.println("LoRa receiver ready on 433 MHz");
}

bool ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    return true;
  }
  const unsigned long now = millis();
  if (now - lastWifiAttemptMs < kWifiRetryMs && lastWifiAttemptMs != 0) {
    return false;
  }
  lastWifiAttemptMs = now;

  Serial.printf("Connecting Wi-Fi %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  const unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 12000) {
    delay(300);
    Serial.print(".");
  }
  Serial.println();
  return WiFi.status() == WL_CONNECTED;
}

void forwardPacket(const String &payload, int rssi) {
  if (!ensureWifi()) {
    Serial.println("Wi-Fi unavailable; packet dropped");
    return;
  }

  JsonDocument document;
  const DeserializationError error = deserializeJson(document, payload);
  if (error) {
    Serial.printf("Malformed LoRa JSON: %s\n", error.c_str());
    return;
  }
  document["rssi"] = rssi;

  String body;
  serializeJson(document, body);

  const String endpoint = String(API_BASE_URL) + "/api/telemetry";
  HTTPClient http;
  http.setTimeout(12000);
  if (!http.begin(endpoint)) {
    Serial.println("HTTP begin failed");
    return;
  }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Gateway-Key", GATEWAY_API_KEY);

  for (int attempt = 1; attempt <= 2; ++attempt) {
    const int status = http.POST(body);
    if (status == 201) {
      Serial.printf("Telemetry accepted (attempt %d): %s\n", attempt, body.c_str());
      break;
    }
    Serial.printf("Ingest failed (%d, attempt %d): %s\n", status, attempt, http.getString().c_str());
    delay(1200);
  }
  http.end();
}

}  // namespace

void setup() {
  Serial.begin(115200);
  delay(300);
  startRadio();
  ensureWifi();
}

void loop() {
  const int packetSize = LoRa.parsePacket();
  if (packetSize <= 0) {
    delay(20);
    return;
  }

  String payload;
  payload.reserve(kMaxPacketBytes);
  while (LoRa.available() && payload.length() < kMaxPacketBytes) {
    payload += static_cast<char>(LoRa.read());
  }
  const int rssi = LoRa.packetRssi();
  Serial.printf("RX %d bytes, RSSI %d dBm: %s\n", packetSize, rssi, payload.c_str());
  forwardPacket(payload, rssi);
}
