import type { Forecast, NodeStatus, Reading } from "../lib/api";
import {
  buildLinePath,
  chartDomain,
  formatClock,
  forecastSeries,
  formatDepth,
  statusTone,
} from "../lib/format";
import { EmptyState, ErrorNote, StatusChip } from "./ui";

const WIDTH = 760;
const HEIGHT = 320;
const LEFT = 46;
const RIGHT = 18;
const TOP = 20;
const BOTTOM = 40;
const PLOT_W = WIDTH - LEFT - RIGHT;
const PLOT_H = HEIGHT - TOP - BOTTOM;

const TONE_COLOR = {
  green: "var(--color-tone-green)",
  amber: "var(--color-tone-amber)",
  red: "var(--color-tone-red)",
  muted: "var(--color-muted)",
} as const;

export function ForecastChart({
  node,
  readings,
  forecasts,
  loading,
  error,
  onRetry,
}: {
  node: NodeStatus | null;
  readings: Reading[];
  forecasts: Forecast[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const history = [...readings]
    .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
    .slice(-36);
  const points = forecastSeries(forecasts);
  const anchorIso = history.at(-1)?.recorded_at ?? forecasts[0]?.issued_at ?? null;
  const anchorMs = anchorIso ? new Date(anchorIso).getTime() : 0;
  const forecastMs = (horizon: number) =>
    (forecasts[0] ? new Date(forecasts[0].issued_at).getTime() : anchorMs) + horizon * 60_000;

  const times = [
    ...history.map((reading) => new Date(reading.recorded_at).getTime()),
    ...points.map((point) => forecastMs(point.horizon)),
    anchorMs,
  ];
  const minT = times.length ? Math.min(...times) : anchorMs - 60 * 60_000;
  const maxT = Math.max(anchorMs + 60 * 60_000, ...times);
  const spanT = Math.max(maxT - minT, 1);
  const xOf = (ms: number) => (ms - minT) / spanT;
  const domain = chartDomain(history, points);
  const yOf = (value: number) =>
    TOP + (1 - (value - domain.min) / Math.max(domain.max - domain.min, 1)) * PLOT_H;

  const historyPath = buildLinePath(
    history.map((reading) => ({
      x: xOf(new Date(reading.recorded_at).getTime()),
      y: reading.water_depth_cm,
    })),
    PLOT_W,
    PLOT_H,
    domain,
  );

  const forecastAnchorValue = history.at(-1)?.water_depth_cm ?? points[0]?.q50 ?? 0;
  const medianPath = buildLinePath(
    [{ x: xOf(anchorMs), y: forecastAnchorValue }, ...points.map((point) => ({ x: xOf(forecastMs(point.horizon)), y: point.q50 }))],
    PLOT_W,
    PLOT_H,
    domain,
  );

  let bandPath = "";
  if (points.length) {
    const lower = points.map((point) => ({
      x: LEFT + xOf(forecastMs(point.horizon)) * PLOT_W,
      y: yOf(point.q10),
    }));
    const upper = [...points].reverse().map((point) => ({
      x: LEFT + xOf(forecastMs(point.horizon)) * PLOT_W,
      y: yOf(point.q90),
    }));
    bandPath = [...lower, ...upper]
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
      .join(" ")
      .concat(" Z");
  }

  const yTicks = [0, domain.max / 2, domain.max];

  if (!node) {
    return (
      <EmptyState title="No node selected">
        The forecast chart appears once a sensor node is registered and selected on the map.
      </EmptyState>
    );
  }

  if (loading && !history.length && !points.length) {
    return (
      <div className="card flex h-[320px] animate-pulse items-center justify-center bg-paper/60" aria-label="Loading forecast">
        <p className="text-[12px] uppercase tracking-[0.14em] text-muted">Loading node history…</p>
      </div>
    );
  }

  if (error && !history.length && !points.length) {
    return <ErrorNote message={error} onRetry={onRetry} />;
  }

  if (!history.length && !points.length) {
    return (
      <EmptyState title="Waiting for the first reading">
        Start the tabletop node or run{" "}
        <span className="font-mono text-[12px]">python firmware/sim_node.py</span> to stream a
        rising and receding container test into the API. The chart draws only measured and
        forecast values.
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <p className="eyebrow">Forecast · Node {node.node_id}</p>
            <h3 className="display mt-1 text-[28px] leading-none">Next 60 minutes</h3>
          </div>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-muted">
            <li className="flex items-center gap-2">
              <span className="h-[2px] w-5 bg-ink" aria-hidden="true" />
              Observed
            </li>
            <li className="flex items-center gap-2">
              <span className="h-[2px] w-5 border-t-2 border-dashed border-accent" aria-hidden="true" />
              Median forecast
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-5 bg-accent/15 ring-1 ring-accent/20" aria-hidden="true" />
              80% band
            </li>
          </ul>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full min-w-[560px]"
            role="img"
            aria-label={`Water depth history and 15 to 60 minute quantile forecast for ${node.location_name}`}
          >
            <rect x={LEFT} y={TOP} width={PLOT_W} height={PLOT_H} fill="transparent" />

            {yTicks.map((tick) => (
              <g key={`y-${tick}`}>
                <line
                  x1={LEFT}
                  x2={LEFT + PLOT_W}
                  y1={yOf(tick)}
                  y2={yOf(tick)}
                  stroke="var(--color-line)"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : "2 5"}
                />
                <text
                  x={LEFT - 9}
                  y={yOf(tick) + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--color-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {Math.round(tick)}
                </text>
              </g>
            ))}

            {[15, 40].map((threshold) => (
              <g key={`threshold-${threshold}`}>
                <line
                  x1={LEFT}
                  x2={LEFT + PLOT_W}
                  y1={yOf(threshold)}
                  y2={yOf(threshold)}
                  stroke={threshold === 15 ? "var(--color-tone-amber)" : "var(--color-tone-red)"}
                  strokeWidth="1"
                  strokeDasharray="5 5"
                  opacity="0.55"
                />
                <text
                  x={LEFT + PLOT_W - 4}
                  y={yOf(threshold) - 5}
                  textAnchor="end"
                  fontSize="9"
                  fill={threshold === 15 ? "var(--color-tone-amber)" : "var(--color-tone-red)"}
                  fontFamily="var(--font-sans)"
                  letterSpacing="0.04em"
                >
                  {threshold === 15 ? "TRUCKS ONLY · 15 cm" : "SUBMERGED · 40 cm"}
                </text>
              </g>
            ))}

            <line
              x1={LEFT + xOf(anchorMs) * PLOT_W}
              x2={LEFT + xOf(anchorMs) * PLOT_W}
              y1={TOP}
              y2={TOP + PLOT_H}
              stroke="var(--color-line-strong)"
              strokeWidth="1"
            />
            <text
              x={LEFT + xOf(anchorMs) * PLOT_W}
              y={HEIGHT - 12}
              textAnchor="middle"
              fontSize="10"
              fill="var(--color-ink-soft)"
              fontFamily="var(--font-mono)"
            >
              now
            </text>

            {bandPath ? <path d={bandPath} fill="var(--color-accent)" opacity="0.14" /> : null}

            {historyPath ? (
              <g transform={`translate(${LEFT} ${TOP})`}>
                <path
                  d={historyPath}
                  fill="none"
                  stroke="var(--color-ink)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            ) : null}

            {points.length ? (
              <g transform={`translate(${LEFT} ${TOP})`}>
                <path
                  d={medianPath}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2.2"
                  strokeDasharray="6 5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            ) : null}

            {points.map((point) => (
              <g key={`point-${point.horizon}`}>
                <circle
                  cx={LEFT + xOf(forecastMs(point.horizon)) * PLOT_W}
                  cy={yOf(point.q50)}
                  r="3.4"
                  fill="var(--color-surface)"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                />
                <text
                  x={LEFT + xOf(forecastMs(point.horizon)) * PLOT_W}
                  y={HEIGHT - 12}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--color-muted)"
                  fontFamily="var(--font-mono)"
                >
                  +{point.horizon}m
                </text>
              </g>
            ))}

            <text
              x={LEFT}
              y={TOP - 7}
              fontSize="9"
              fill="var(--color-muted)"
              fontFamily="var(--font-sans)"
              letterSpacing="0.08em"
            >
              DEPTH, CM
            </text>
          </svg>
        </div>

        <div className="grid grid-cols-2 divide-x divide-line border-t border-line sm:grid-cols-4">
          {points.length ? (
            points.map((point) => (
              <div key={`cell-${point.horizon}`} className="px-4 py-4">
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                  +{point.horizon} min
                </p>
                <p className="num mt-2 text-[24px] leading-none">{formatDepth(point.q50)}<span className="ml-1 text-[11px] text-muted">cm</span></p>
                <p className="num mt-2 text-[10px] text-muted">
                  {formatDepth(point.q10)}–{formatDepth(point.q90)} cm
                </p>
                <span
                  className="mt-2 block h-[3px] w-6"
                  style={{ background: TONE_COLOR[statusTone(
                    forecasts.find((forecast) => forecast.horizon_min === point.horizon)?.predicted_status ?? null,
                  )] }}
                />
              </div>
            ))
          ) : (
            <div className="col-span-full px-4 py-4 text-[12px] text-muted">
              No forecast issued for this node yet.
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.12em] text-muted">
        <span>
          Last reading {formatClock(anchorIso)} · issued{" "}
          {forecasts[0] ? formatClock(forecasts[0].issued_at) : "—"}
        </span>
        <StatusChip status={node.passability_status} />
      </div>
      <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-muted sm:hidden">
        Swipe the chart to reach the 15–60 minute forecast
      </p>

      <table className="sr-only">
        <caption>Forecast quantiles by horizon</caption>
        <thead>
          <tr>
            <th scope="col">Horizon (minutes)</th>
            <th scope="col">10th percentile (cm)</th>
            <th scope="col">Median (cm)</th>
            <th scope="col">90th percentile (cm)</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={`row-${point.horizon}`}>
              <td>{point.horizon}</td>
              <td>{point.q10.toFixed(1)}</td>
              <td>{point.q50.toFixed(1)}</td>
              <td>{point.q90.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
