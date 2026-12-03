import { useState } from "react";

import { usePolling } from "../hooks/usePolling";
import { api, type Benchmark, type BenchmarkMetrics, type NodeStatus, type Report } from "../lib/api";
import { formatDepth, formatRelativeTime } from "../lib/format";
import { EmptyState, ErrorNote, StatusChip } from "./ui";

type DeskTab = "queue" | "health" | "benchmark";

export function AdminPanel({
  token,
  nodes,
  onModerated,
}: {
  token: string;
  nodes: NodeStatus[];
  onModerated?: () => void;
}) {
  const [tab, setTab] = useState<DeskTab>("queue");
  const pending = usePolling(() => api.getPendingReports(token), 15_000, token, Boolean(token));
  const benchmarks = usePolling(() => api.getBenchmarks(token), 60_000, token, Boolean(token));
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const nodeName = (nodeId: number) =>
    nodes.find((node) => node.node_id === nodeId)?.location_name ?? `Node ${nodeId}`;

  async function decide(reportId: number, decision: "verified" | "rejected") {
    setBusyId(reportId);
    setActionError(null);
    try {
      await api.verifyReport(reportId, decision, token);
      pending.refresh();
      onModerated?.();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not update the report.");
    } finally {
      setBusyId(null);
    }
  }

  const online = nodes.filter((node) => node.is_online).length;
  const reporting = nodes.filter((node) => node.latest_depth_cm !== null).length;

  return (
    <div className="pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6">
        <div>
          <p className="eyebrow">Administrator / VCDRRMO</p>
          <h1 className="display mt-2 text-[52px] leading-[0.95] sm:text-[68px]">Operations desk</h1>
          <p className="mt-4 max-w-[62ch] text-[14px] leading-relaxed text-ink-soft">
            Verify motorist sightings against the sensor record, inspect node health, and read the
            held-out storm benchmark for the Quantile-GRU nowcaster.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-0 border border-line bg-surface">
          <div className="border-r border-line px-4 py-3">
            <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Nodes online</p>
            <p className="num mt-1 text-[22px]">
              {online}<span className="text-[11px] text-muted">/{nodes.length}</span>
            </p>
          </div>
          <div className="border-r border-line px-4 py-3">
            <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Reporting</p>
            <p className="num mt-1 text-[22px]">{reporting}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Pending</p>
            <p className="num mt-1 text-[22px]">{pending.data?.length ?? "—"}</p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-1 border-b border-line" role="tablist" aria-label="Admin desk sections">
        {(
          [
            ["queue", "Review queue"],
            ["health", "Node health"],
            ["benchmark", "Model benchmark"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px min-h-[44px] border-b-2 px-4 py-3 text-[12px] font-semibold transition-colors ${
              tab === key
                ? "border-ink text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
            {key === "queue" && pending.data?.length ? (
              <span className="num ml-2 inline-block bg-tone-amber/15 px-1.5 py-0.5 text-[10px] text-tone-amber">
                {pending.data.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="py-8">
        {tab === "queue" ? (
          actionError ? <div className="mb-4"><ErrorNote message={actionError} /></div> : null
        ) : null}

        {tab === "queue" && pending.error && !pending.data ? (
          <ErrorNote message={pending.error} onRetry={pending.refresh} />
        ) : tab === "queue" && !pending.data?.length ? (
          <EmptyState title="Verification queue is clear">
            New motorist sightings arrive here as pending. Nothing is published to the public map
            without a decision from this desk.
          </EmptyState>
        ) : tab === "queue" ? (
          <ul className="space-y-3">
            {pending.data?.map((report: Report) => (
              <li key={report.report_id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-muted">
                      Sighting #{report.report_id} · {formatRelativeTime(report.created_at)}
                    </p>
                    <p className="mt-1 text-[15px] font-semibold">{nodeName(report.node_id)}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <StatusChip status={report.reported_status} />
                      <span className="text-[11px] text-muted">reported by user #{report.user_id}</span>
                    </div>
                    <p className="mt-3 max-w-[62ch] text-[13px] leading-relaxed text-ink-soft">
                      {report.remarks?.trim() ? `“${report.remarks.trim()}”` : "No note was left."}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-primary min-h-[44px] px-4 text-[12px]"
                      disabled={busyId === report.report_id}
                      onClick={() => void decide(report.report_id, "verified")}
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline min-h-[44px] px-4 text-[12px]"
                      disabled={busyId === report.report_id}
                      onClick={() => void decide(report.report_id, "rejected")}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {tab === "health" ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-muted">
                Last refreshed {pending.lastUpdated ? formatRelativeTime(pending.lastUpdated.toISOString()) : "—"}
              </p>
              <button type="button" className="btn btn-outline min-h-[44px] text-[12px]" onClick={pending.refresh}>
                Refresh
              </button>
            </div>
            <div className="mt-4 overflow-x-auto border border-line bg-surface">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-paper/60 text-[9px] uppercase tracking-[0.12em] text-muted">
                    <th className="px-4 py-3 font-semibold">Node</th>
                    <th className="px-4 py-3 font-semibold">Link</th>
                    <th className="px-4 py-3 font-semibold">Last seen</th>
                    <th className="px-4 py-3 font-semibold">Depth</th>
                    <th className="px-4 py-3 font-semibold">Passability</th>
                    <th className="px-4 py-3 font-semibold">Rainfall</th>
                    <th className="px-4 py-3 font-semibold">Mount</th>
                    <th className="px-4 py-3 font-semibold">Coordinates</th>
                  </tr>
                </thead>
                <tbody>
                  {nodes.map((node) => (
                    <tr key={node.node_id} className="border-b border-line last:border-0">
                      <td className="px-4 py-4">
                        <p className="text-[12px] font-semibold">{node.location_name}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted">{node.node_code}</p>
                      </td>
                      <td className="px-4 py-4 text-[12px]">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{
                              background: node.is_online
                                ? "var(--color-tone-green)"
                                : "var(--color-line-strong)",
                            }}
                          />
                          {node.is_online ? "Online" : "Offline"}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-[12px] text-muted">{formatRelativeTime(node.last_seen)}</td>
                      <td className="num px-4 py-4 text-[12px]">{formatDepth(node.latest_depth_cm)} cm</td>
                      <td className="px-4 py-4"><StatusChip status={node.passability_status} /></td>
                      <td className="num px-4 py-4 text-[12px]">
                        {node.rainfall_mm === null ? "—" : `${node.rainfall_mm.toFixed(1)} mm`}
                      </td>
                      <td className="num px-4 py-4 text-[12px]">{node.mount_height_cm.toFixed(0)} cm</td>
                      <td className="num px-4 py-4 text-[11px] text-muted">
                        {node.latitude.toFixed(4)}, {node.longitude.toFixed(4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 max-w-[72ch] text-[11px] leading-relaxed text-muted">
              Health is inferred from the latest stored reading and the 15-minute online window.
              Battery and RSSI are carried in the LoRa packet for field diagnostics but are not part
              of the five-table schema.
            </p>
          </div>
        ) : null}

        {tab === "benchmark" ? (
          <BenchmarkView
            benchmark={benchmarks.data}
            error={benchmarks.error}
            loading={benchmarks.loading}
            onRetry={benchmarks.refresh}
          />
        ) : null}
      </div>
    </div>
  );
}

function BenchmarkView({
  benchmark,
  error,
  loading,
  onRetry,
}: {
  benchmark: Benchmark | null;
  error: string | null;
  loading: boolean;
  onRetry: () => void;
}) {
  if (loading && !benchmark) {
    return <div className="h-[220px] animate-pulse border border-line bg-surface/70" />;
  }
  if (!benchmark) {
    if (error?.toLowerCase().includes("no benchmark artifact")) {
      return (
        <EmptyState title="No benchmark artifact yet">
          Train the model and compute held-out storm metrics, then reload this desk:
          <span className="mt-2 block border border-line bg-paper/60 px-3 py-2 font-mono text-[12px] text-ink">
            python -m ml.train
          </span>
        </EmptyState>
      );
    }
    return <ErrorNote message={error ?? "Benchmark metrics are unavailable."} onRetry={onRetry} />;
  }

  const gru = benchmark.test.quantile_gru;
  const base = benchmark.test.persistence;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Architecture" value="1-layer Quantile-GRU" detail={`${benchmark.model.hidden_units} hidden units · ${benchmark.model.parameters.toLocaleString()} params`} />
        <Fact label="Held-out test" value={`${benchmark.test.samples.toLocaleString()} windows`} detail={`${benchmark.split.test.join(" · ")}`} />
        <Fact label="Training storms" value={`${benchmark.split.train.length} events`} detail={benchmark.split.train.join(" · ")} />
        <Fact label="Interval" value="80% predictive" detail={`Quantiles ${benchmark.model.quantiles.join(" / ")}`} />
      </div>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="display text-[34px] leading-none">Quantile-GRU vs Persistence</h2>
            <p className="mt-2 text-[12px] text-muted">
              Held-out whole-storm evaluation. Lower error is better; higher coverage and detection are better.
            </p>
          </div>
          <span className="text-[10px] uppercase tracking-[0.12em] text-muted">
            Generated {new Date(benchmark.generated_at).toLocaleString()}
          </span>
        </div>

        <div className="mt-5 card divide-y divide-line">
          <ComparisonRow label="MAE" unit="cm" gru={gru.mae_cm} base={base.mae_cm} better="lower" />
          <ComparisonRow label="RMSE" unit="cm" gru={gru.rmse_cm} base={base.rmse_cm} better="lower" />
          <ComparisonRow label="80% coverage" unit="%" gru={gru.coverage_80 * 100} base={base.coverage_80 * 100} better="higher" />
          <ComparisonRow label="≥15 cm detection" unit="%" gru={gru.thresholds["15"].detection_rate * 100} base={base.thresholds["15"].detection_rate * 100} better="higher" />
          <ComparisonRow label=">40 cm detection" unit="%" gru={gru.thresholds["40"].detection_rate * 100} base={base.thresholds["40"].detection_rate * 100} better="higher" />
          <ComparisonRow label="≥15 cm accuracy" unit="%" gru={gru.thresholds["15"].accuracy * 100} base={base.thresholds["15"].accuracy * 100} better="higher" />
          <ComparisonRow label=">40 cm accuracy" unit="%" gru={gru.thresholds["40"].accuracy * 100} base={base.thresholds["40"].accuracy * 100} better="higher" />
          <ComparisonRow label="Mean lead time · 15 cm" unit="min" gru={gru.thresholds["15"].mean_lead_time_min} base={base.thresholds["15"].mean_lead_time_min} better="higher" />
          <ComparisonRow label="Mean lead time · 40 cm" unit="min" gru={gru.thresholds["40"].mean_lead_time_min} base={base.thresholds["40"].mean_lead_time_min} better="higher" />
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-[10px] uppercase tracking-[0.12em] text-muted">
          <span className="flex items-center gap-2"><span className="h-2 w-4 bg-accent" /> Quantile-GRU</span>
          <span className="flex items-center gap-2"><span className="h-2 w-4 bg-line-strong" /> Persistence baseline</span>
        </div>
      </section>

      <section>
        <h2 className="display text-[30px] leading-none">Error by horizon</h2>
        <div className="mt-4 overflow-x-auto border border-line bg-surface">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/60 text-[9px] uppercase tracking-[0.12em] text-muted">
                <th className="px-4 py-3 font-semibold">Horizon</th>
                <th className="px-4 py-3 font-semibold">GRU MAE</th>
                <th className="px-4 py-3 font-semibold">Persistence MAE</th>
                <th className="px-4 py-3 font-semibold">GRU RMSE</th>
                <th className="px-4 py-3 font-semibold">GRU 80% coverage</th>
              </tr>
            </thead>
            <tbody>
              {benchmark.model.horizons_min.map((horizon) => {
                const g = benchmark.test.per_horizon.quantile_gru[String(horizon)] as BenchmarkMetrics;
                const p = benchmark.test.per_horizon.persistence[String(horizon)] as BenchmarkMetrics;
                return (
                  <tr key={horizon} className="border-b border-line last:border-0 text-[12px]">
                    <td className="num px-4 py-3">+{horizon} min</td>
                    <td className="num px-4 py-3">{g.mae_cm.toFixed(3)} cm</td>
                    <td className="num px-4 py-3 text-muted">{p.mae_cm.toFixed(3)} cm</td>
                    <td className="num px-4 py-3">{g.rmse_cm.toFixed(3)} cm</td>
                    <td className="num px-4 py-3">{(g.coverage_80 * 100).toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border border-line bg-paper/60 p-5">
        <p className="eyebrow">Provenance</p>
        <dl className="mt-3 grid gap-4 text-[12px] sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-ink-soft">Rainfall source</dt>
            <dd className="mt-0.5 text-muted">{benchmark.data.rainfall_source}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-soft">Depth series</dt>
            <dd className="mt-0.5 text-muted">{benchmark.data.depth_source}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-soft">Split discipline</dt>
            <dd className="mt-0.5 text-muted">{benchmark.split.unit}; no window crosses an event boundary</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-soft">Training</dt>
            <dd className="mt-0.5 text-muted">
              {benchmark.model.epochs} epochs · final Pinball loss {benchmark.model.final_train_loss?.toFixed(4) ?? "—"}
            </dd>
          </div>
        </dl>
        {benchmark.notes ? <p className="mt-4 max-w-[84ch] text-[11px] leading-relaxed text-muted">{benchmark.notes}</p> : null}
      </section>
    </div>
  );
}

function Fact({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div>
      <p className="text-[9px] uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-1 text-[14px] font-semibold text-ink">{value}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{detail}</p>
    </div>
  );
}

function ComparisonRow({
  label,
  unit,
  gru,
  base,
  better,
}: {
  label: string;
  unit: string;
  gru: number;
  base: number;
  better: "lower" | "higher";
}) {
  const max = Math.max(gru, base, 0.0001);
  const gruWidth = Math.max(2, (gru / max) * 100);
  const baseWidth = Math.max(2, (base / max) * 100);
  const gruWins = better === "lower" ? gru < base : gru > base;

  return (
    <div className="grid gap-3 px-4 py-3 sm:grid-cols-[170px_1fr] sm:items-center">
      <div>
        <p className="text-[12px] font-semibold text-ink-soft">{label}</p>
        <p className="text-[9px] uppercase tracking-[0.1em] text-muted">{better} is better</p>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <span className="w-[132px] shrink-0 text-[10px] uppercase tracking-[0.08em] text-muted">Quantile-GRU</span>
          <div className="h-2 flex-1 bg-paper-deep">
            <div className="h-full bg-accent" style={{ width: `${gruWidth}%` }} />
          </div>
          <span className={`num w-[90px] text-right text-[11px] ${gruWins ? "text-ink" : "text-muted"}`}>
            {gru.toFixed(unit === "cm" ? 3 : 1)}{unit === "%" ? "%" : ` ${unit}`}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-[132px] shrink-0 text-[10px] uppercase tracking-[0.08em] text-muted">Persistence</span>
          <div className="h-2 flex-1 bg-paper-deep">
            <div className="h-full bg-line-strong" style={{ width: `${baseWidth}%` }} />
          </div>
          <span className="num w-[90px] text-right text-[11px] text-muted">
            {base.toFixed(unit === "cm" ? 3 : 1)}{unit === "%" ? "%" : ` ${unit}`}
          </span>
        </div>
      </div>
    </div>
  );
}
