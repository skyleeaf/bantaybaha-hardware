import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "../hooks/useAuth";
import { api, type NodeStatus, type PassabilityStatus } from "../lib/api";
import { formatRelativeTime } from "../lib/format";
import { Modal } from "./ui";

const OPTIONS: { status: PassabilityStatus; label: string; help: string; color: string }[] = [
  {
    status: "Passable to Light Vehicles",
    label: "Passable to light vehicles",
    help: "Under 15 cm. Motorcycles and sedans can pass.",
    color: "var(--color-tone-green)",
  },
  {
    status: "Trucks Only / Caution",
    label: "Trucks only",
    help: "15–40 cm. Avoid low-clearance vehicles.",
    color: "var(--color-tone-amber)",
  },
  {
    status: "Submerged / Not Passable",
    label: "Submerged",
    help: "Above 40 cm. Impassable to light traffic.",
    color: "var(--color-tone-red)",
  },
];

export function ReportDialog({
  open,
  onClose,
  nodes,
  defaultNodeId,
  onRequestAuth,
}: {
  open: boolean;
  onClose: () => void;
  nodes: NodeStatus[];
  defaultNodeId: number | null;
  onRequestAuth: () => void;
}) {
  const { user, token } = useAuth();
  const [nodeId, setNodeId] = useState<number | null>(defaultNodeId);
  const [status, setStatus] = useState<PassabilityStatus>("Passable to Light Vehicles");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const nodeKey = nodes.map((node) => node.node_id).join(",");

  useEffect(() => {
    if (open) {
      setNodeId(defaultNodeId ?? nodes[0]?.node_id ?? null);
      setStatus("Passable to Light Vehicles");
      setRemarks("");
      setError(null);
      setBusy(false);
      setSubmittedId(null);
    }
    // Polling returns a fresh nodes array; only a change in the node set
    // should reset the form the motorist is filling in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultNodeId, nodeKey]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!token || !user) {
      setError("Sign in as a registered motorist to submit a sighting.");
      return;
    }
    if (nodeId === null) {
      setError("Choose the monitored choke point you are reporting.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const report = await api.submitReport(
        { node_id: nodeId, reported_status: status, remarks: remarks.trim() || null },
        token,
      );
      setSubmittedId(report.report_id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit the sighting.");
    } finally {
      setBusy(false);
    }
  }

  if (!user || !token) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="Sign in to report"
        description="Sightings come from registered motorists so the administrator desk can trace and verify each submission."
      >
        <button type="button" className="btn btn-accent w-full" onClick={onRequestAuth}>
          Sign in or create an account
        </button>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          A sighting is saved as <span className="font-semibold text-ink-soft">pending</span> and
          does not appear on the public map until an administrator verifies it.
        </p>
      </Modal>
    );
  }

  if (user.role !== "motorist") {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="Administrator account"
        description="The role matrix separates duties: administrators verify and reject sightings, while registered motorists submit them."
      >
        <p className="text-[13px] leading-relaxed text-ink-soft">
          Open the Admin desk to review the pending queue. To test the motorist flow, sign in with
          a registered motorist account.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={submittedId ? "Sighting submitted" : "Report a sighting"}
      description={
        submittedId
          ? "Your report is pending administrator verification. It will appear on the public map only after it is verified."
          : "Record what you see at a monitored choke point. Reports are checked against the sensor record before they are published."
      }
    >
      {submittedId ? (
        <div>
          <div className="border border-line bg-paper/60 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">Reference</p>
            <p className="num mt-1 text-[22px]">Sighting #{submittedId}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
              Status: pending. An administrator will verify or reject it from the Admin desk.
            </p>
          </div>
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={onClose}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5">
          <div>
            <label htmlFor="report-node" className="mb-1.5 block text-[12px] font-semibold text-ink-soft">
              Choke point
            </label>
            <select
              id="report-node"
              className="field"
              value={nodeId ?? ""}
              onChange={(event) => setNodeId(Number(event.target.value))}
              required
            >
              {nodes.map((node) => (
                <option key={node.node_id} value={node.node_id}>
                  {node.location_name} ({formatRelativeTime(node.last_seen)})
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="mb-2 block text-[12px] font-semibold text-ink-soft">Observed passability</legend>
            <div className="space-y-2">
              {OPTIONS.map((option) => (
                <label
                  key={option.status}
                  className={`flex cursor-pointer items-start gap-3 border p-3 transition-colors ${
                    status === option.status ? "border-ink bg-paper/70" : "border-line hover:border-line-strong"
                  }`}
                >
                  <input
                    type="radio"
                    name="reported-status"
                    value={option.status}
                    checked={status === option.status}
                    onChange={() => setStatus(option.status)}
                    className="mt-1 h-4 w-4 accent-[#0f5b4a]"
                  />
                  <span>
                    <span className="flex items-center gap-2 text-[13px] font-semibold">
                      <span className="h-2 w-2 rounded-full" style={{ background: option.color }} aria-hidden="true" />
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{option.help}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="report-remarks" className="mb-1.5 block text-[12px] font-semibold text-ink-soft">
              Note <span className="font-normal text-muted">(optional, 500 characters)</span>
            </label>
            <textarea
              id="report-remarks"
              className="field"
              maxLength={500}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              placeholder="Where on the road, and what vehicles were getting through?"
            />
          </div>

          {error ? (
            <p role="alert" className="border border-[#a83c30]/35 bg-[#a83c30]/5 px-3 py-2 text-[12px] text-[#8f3026]">
              {error}
            </p>
          ) : null}

          <button type="submit" className="btn btn-accent w-full" disabled={busy || !nodes.length}>
            {busy ? "Submitting…" : "Submit sighting for verification"}
          </button>
        </form>
      )}
    </Modal>
  );
}
