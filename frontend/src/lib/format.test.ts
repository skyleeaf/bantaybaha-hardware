import { describe, expect, it } from "vitest";

import {
  buildLinePath,
  chartDomain,
  formatDepth,
  formatRelativeTime,
  forecastSeries,
  statusLabel,
  statusTone,
} from "./format";
import type { Forecast, Reading } from "./api";

describe("statusTone", () => {
  it("maps the three MMDA statuses to their map tones", () => {
    expect(statusTone("Passable to Light Vehicles")).toBe("green");
    expect(statusTone("Trucks Only / Caution")).toBe("amber");
    expect(statusTone("Submerged / Not Passable")).toBe("red");
  });

  it("uses muted for nodes with no reading", () => {
    expect(statusTone(null)).toBe("muted");
  });
});

describe("statusLabel", () => {
  it("shortens statuses for dense map badges without changing meaning", () => {
    expect(statusLabel("Passable to Light Vehicles")).toBe("Passable");
    expect(statusLabel("Trucks Only / Caution")).toBe("Trucks only");
    expect(statusLabel("Submerged / Not Passable")).toBe("Submerged");
    expect(statusLabel(null)).toBe("No reading");
  });
});

describe("formatDepth", () => {
  it("renders one decimal and an em dash for missing telemetry", () => {
    expect(formatDepth(24)).toBe("24.0");
    expect(formatDepth(6.46)).toBe("6.5");
    expect(formatDepth(null)).toBe("—");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  it("describes recent telemetry in plain language", () => {
    expect(formatRelativeTime("2026-12-04T11:59:40Z", now)).toBe("just now");
    expect(formatRelativeTime("2026-12-04T11:55:00Z", now)).toBe("5 min ago");
    expect(formatRelativeTime("2026-12-04T10:48:00Z", now)).toBe("1 h 12 min ago");
    expect(formatRelativeTime(null, now)).toBe("No signal");
  });
});

describe("forecastSeries", () => {
  it("sorts horizons and derives each band point", () => {
    const forecasts: Forecast[] = [
      {
        forecast_id: 2,
        node_id: 1,
        horizon_min: 30,
        q10_cm: 20,
        q50_cm: 24,
        q90_cm: 29,
        predicted_status: "Trucks Only / Caution",
        issued_at: "2026-12-04T12:00:00Z",
      },
      {
        forecast_id: 1,
        node_id: 1,
        horizon_min: 15,
        q10_cm: 18,
        q50_cm: 21,
        q90_cm: 25,
        predicted_status: "Trucks Only / Caution",
        issued_at: "2026-12-04T12:00:00Z",
      },
    ];
    expect(forecastSeries(forecasts)).toEqual([
      { horizon: 15, q10: 18, q50: 21, q90: 25 },
      { horizon: 30, q10: 20, q50: 24, q90: 29 },
    ]);
  });
});

describe("chartDomain", () => {
  it("covers history and forecast bands with a zero floor", () => {
    const readings: Reading[] = [
      {
        reading_id: 1,
        node_id: 1,
        water_depth_cm: 12,
        rainfall_mm: 2,
        passability_status: "Passable to Light Vehicles",
        recorded_at: "2026-12-04T11:00:00Z",
      },
    ];
    const domain = chartDomain(readings, [{ horizon: 15, q10: 8, q50: 14, q90: 22 }]);
    expect(domain.min).toBe(0);
    expect(domain.max).toBeGreaterThanOrEqual(22);
  });
});

describe("buildLinePath", () => {
  it("maps values onto an SVG viewbox", () => {
    const path = buildLinePath(
      [
        { x: 0, y: 0 },
        { x: 1, y: 10 },
      ],
      100,
      50,
      { min: 0, max: 10 },
    );
    expect(path).toBe("M 0.00 50.00 L 100.00 0.00");
  });
});
