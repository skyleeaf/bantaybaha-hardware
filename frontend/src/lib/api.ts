const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/$/, "");

export type PassabilityStatus =
  | "Passable to Light Vehicles"
  | "Trucks Only / Caution"
  | "Submerged / Not Passable";

export interface NodeStatus {
  node_id: number;
  node_code: string;
  location_name: string;
  latitude: number;
  longitude: number;
  mount_height_cm: number;
  is_active: boolean;
  latest_depth_cm: number | null;
  rainfall_mm: number | null;
  passability_status: PassabilityStatus | null;
  last_seen: string | null;
  is_online: boolean;
}

export interface Reading {
  reading_id: number;
  node_id: number;
  water_depth_cm: number;
  rainfall_mm: number;
  passability_status: PassabilityStatus;
  recorded_at: string;
}

export interface Forecast {
  forecast_id: number;
  node_id: number;
  horizon_min: number;
  q10_cm: number;
  q50_cm: number;
  q90_cm: number;
  predicted_status: PassabilityStatus;
  issued_at: string;
}

export interface Report {
  report_id: number;
  node_id: number;
  user_id: number;
  reported_status: PassabilityStatus;
  remarks: string | null;
  verification_status: "pending" | "verified" | "rejected";
  created_at: string;
}

export interface User {
  user_id: number;
  username: string;
  role: "motorist" | "admin";
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ReportPayload {
  node_id: number;
  reported_status: PassabilityStatus;
  remarks?: string | null;
}

export interface Benchmark {
  generated_at: string;
  data: {
    rainfall_source: string;
    depth_source: string;
    per_storm_rainfall_source?: Record<string, string>;
    sampling_minutes?: number;
  };
  split: { train: string[]; test: string[]; unit: string };
  model: {
    architecture: string;
    layers: number;
    hidden_units: number;
    parameters: number;
    quantiles: number[];
    horizons_min: number[];
    epochs: number;
    final_train_loss: number | null;
  };
  test: {
    samples: number;
    quantile_gru: BenchmarkMetrics;
    persistence: BenchmarkMetrics;
    per_horizon: Record<string, Record<string, BenchmarkMetrics>>;
  };
  notes?: string;
}

export interface BenchmarkMetrics {
  mae_cm: number;
  rmse_cm: number;
  coverage_80: number;
  thresholds: Record<
    string,
    {
      accuracy: number;
      detection_rate: number;
      mean_lead_time_min: number;
      observed_crossings: number;
    }
  >;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string | null;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }
  return payload as T;
}

export const api = {
  baseUrl: API_BASE_URL,

  getNodes: () => request<NodeStatus[]>("/api/nodes"),

  getReadings: (nodeId: number, limit = 120) =>
    request<Reading[]>(`/api/nodes/${nodeId}/readings?limit=${limit}`),

  getForecasts: (nodeId: number) => request<Forecast[]>(`/api/nodes/${nodeId}/forecasts`),

  getVerifiedReports: () => request<Report[]>("/api/reports?status=verified"),

  getNotice: () => request<{ notice: string }>("/api/notice"),

  register: (username: string, password: string) =>
    request<User>("/api/auth/register", {
      method: "POST",
      body: { username, password },
    }),

  login: (username: string, password: string) =>
    request<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: { username, password },
    }),

  me: (token: string) => request<User>("/api/auth/me", { token }),

  submitReport: (payload: ReportPayload, token: string) =>
    request<Report>("/api/reports", { method: "POST", body: payload, token }),

  getPendingReports: (token: string) =>
    request<Report[]>("/api/admin/reports/pending", { token }),

  verifyReport: (
    reportId: number,
    verificationStatus: "verified" | "rejected",
    token: string,
  ) =>
    request<Report>(`/api/admin/reports/${reportId}/verify`, {
      method: "PATCH",
      body: { verification_status: verificationStatus },
      token,
    }),

  getBenchmarks: (token: string) => request<Benchmark>("/api/admin/benchmarks", { token }),
};
