import type { NodeStatus, Report } from "../lib/api";
import { formatRelativeTime } from "../lib/format";
import { EmptyState, ErrorNote, StatusChip } from "./ui";

export function ReportsPanel({
  reports,
  nodes,
  loading,
  error,
  onRetry,
}: {
  reports: Report[];
  nodes: NodeStatus[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const nodeName = (nodeId: number) =>
    nodes.find((node) => node.node_id === nodeId)?.location_name ??
    `Node ${nodeId}`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="eyebrow">Crowdsourced confirmations</p>
          <h2 className="display mt-1 text-[42px] leading-none sm:text-[52px]">From the road</h2>
        </div>
        <p className="max-w-[38ch] text-[12px] leading-relaxed text-muted">
          Only sightings marked <span className="font-semibold text-ink">verified</span> by an
          administrator appear here. Pending and rejected reports stay out of the public map.
        </p>
      </div>

      {error && !reports.length ? <div className="mt-5"><ErrorNote message={error} onRetry={onRetry} /></div> : null}

      {loading && !reports.length ? (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {[0, 1].map((key) => (
            <div key={key} className="h-[120px] animate-pulse border border-line bg-surface/70" />
          ))}
        </div>
      ) : null}

      {!loading && !error && reports.length === 0 ? (
        <div className="mt-5">
          <EmptyState title="No verified sightings yet">
            Motorists can submit a passability sighting from the header. It becomes visible only
            after an administrator verifies it against the sensor record.
          </EmptyState>
        </div>
      ) : null}

      {reports.length ? (
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {reports.map((report) => (
            <li key={report.report_id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-ink-soft">{nodeName(report.node_id)}</p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted">
                    Verified · {formatRelativeTime(report.created_at)}
                  </p>
                </div>
                <StatusChip status={report.reported_status} />
              </div>
              <p className="mt-4 text-[14px] leading-relaxed text-ink-soft">
                {report.remarks?.trim() ? `“${report.remarks.trim()}”` : "No note was left with this sighting."}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
