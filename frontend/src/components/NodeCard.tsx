import type { Forecast, NodeStatus } from "../lib/api";
import { formatDepth, formatRelativeTime, statusTone } from "../lib/format";
import { StatusChip } from "./ui";

const TONE_COLOR = {
  green: "var(--color-tone-green)",
  amber: "var(--color-tone-amber)",
  red: "var(--color-tone-red)",
  muted: "var(--color-muted)",
} as const;

export function NodeCard({
  node,
  selected,
  onSelect,
  nextForecast,
}: {
  node: NodeStatus;
  selected: boolean;
  onSelect: () => void;
  nextForecast: Forecast | null;
}) {
  const tone = statusTone(node.passability_status);
  const color = TONE_COLOR[tone];
  const shortName = (node.location_name.split("—").pop()?.trim() ?? node.location_name).replace(
    "Barangay ",
    "",
  );

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`card group relative block w-full overflow-hidden p-5 text-left transition-transform duration-150 hover:-translate-y-[2px] ${
        selected ? "border-ink shadow-[0_10px_30px_rgba(18,32,28,0.08)]" : ""
      }`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: color }}
      />

      <span className="flex items-start justify-between gap-3 pl-2">
        <span>
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
            Node {node.node_id} · {shortName}
          </span>
          <span className="mt-1 block font-mono text-[10px] tracking-tight text-muted/80">
            {node.node_code}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${node.is_online ? "online-dot" : ""}`}
            style={{ background: node.is_online ? "var(--color-tone-green)" : "var(--color-line-strong)" }}
          />
          {node.is_online ? "Online" : "Offline"}
        </span>
      </span>

      <span className="mt-5 flex items-end gap-2 pl-2">
        <span className="num text-[58px] font-medium leading-[0.8] tracking-[-0.06em]">
          {formatDepth(node.latest_depth_cm)}
        </span>
        <span className="mb-1 text-[12px] font-medium text-muted">cm</span>
      </span>

      <span className="mt-4 flex flex-wrap items-center gap-2 pl-2">
        <StatusChip status={node.passability_status} />
        <span className="text-[11px] text-muted">{formatRelativeTime(node.last_seen)}</span>
      </span>

      <span className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4 pl-2">
        <span className="block">
          <span className="block text-[9px] uppercase tracking-[0.12em] text-muted">Rainfall</span>
          <span className="num mt-1 block text-[13px]">
            {node.rainfall_mm === null ? "—" : `${node.rainfall_mm.toFixed(1)} mm`}
          </span>
        </span>
        <span className="block">
          <span className="block text-[9px] uppercase tracking-[0.12em] text-muted">+30 min</span>
          <span className="num mt-1 block text-[13px]">
            {nextForecast ? `${formatDepth(nextForecast.q50_cm)} cm` : "—"}
          </span>
        </span>
        <span className="block">
          <span className="block text-[9px] uppercase tracking-[0.12em] text-muted">Mount</span>
          <span className="num mt-1 block text-[13px]">{node.mount_height_cm.toFixed(0)} cm</span>
        </span>
      </span>
    </button>
  );
}
