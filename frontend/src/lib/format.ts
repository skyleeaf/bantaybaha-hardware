import type { Forecast, PassabilityStatus, Reading } from "./api";

export type Tone = "green" | "amber" | "red" | "muted";

const TONES: Record<PassabilityStatus, Tone> = {
  "Passable to Light Vehicles": "green",
  "Trucks Only / Caution": "amber",
  "Submerged / Not Passable": "red",
};

const LABELS: Record<PassabilityStatus, string> = {
  "Passable to Light Vehicles": "Passable",
  "Trucks Only / Caution": "Trucks only",
  "Submerged / Not Passable": "Submerged",
};

export function statusTone(status: PassabilityStatus | null): Tone {
  return status ? TONES[status] : "muted";
}

export function statusLabel(status: PassabilityStatus | null): string {
  return status ? LABELS[status] : "No reading";
}

export function formatDepth(value: number | null): string {
  return value === null || value === undefined ? "—" : value.toFixed(1);
}

export function formatRelativeTime(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "No signal";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "No signal";

  const seconds = Math.max(0, Math.round((now.getTime() - then) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours < 24) {
    return remaining === 0 ? `${hours} h ago` : `${hours} h ${remaining} min ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days} d ago`;
}

export function formatClock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export interface ForecastPoint {
  horizon: number;
  q10: number;
  q50: number;
  q90: number;
}

export function forecastSeries(forecasts: Forecast[]): ForecastPoint[] {
  return [...forecasts]
    .sort((a, b) => a.horizon_min - b.horizon_min)
    .map((forecast) => ({
      horizon: forecast.horizon_min,
      q10: forecast.q10_cm,
      q50: forecast.q50_cm,
      q90: forecast.q90_cm,
    }));
}

export interface Domain {
  min: number;
  max: number;
}

export function chartDomain(readings: Reading[], forecast: ForecastPoint[]): Domain {
  const values = readings.map((reading) => reading.water_depth_cm);
  for (const point of forecast) {
    values.push(point.q10, point.q50, point.q90);
  }
  const highest = values.length ? Math.max(...values) : 0;
  return { min: 0, max: Math.max(10, Math.ceil(highest * 1.15)) };
}

export interface ChartPoint {
  x: number;
  y: number;
}

export function buildLinePath(
  points: ChartPoint[],
  width: number,
  height: number,
  domain: Domain,
): string {
  if (!points.length) return "";
  const span = Math.max(domain.max - domain.min, 1);
  return points
    .map((point, index) => {
      const x = (point.x / 1) * width;
      const y = height - ((point.y - domain.min) / span) * height;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}
