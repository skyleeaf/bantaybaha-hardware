import { useEffect, useState } from "react";

import { AdminPanel } from "./components/AdminPanel";
import { AuthDialog } from "./components/AuthDialog";
import { Footer, NoticeBar } from "./components/Chrome";
import { ForecastChart } from "./components/ForecastChart";
import { Header } from "./components/Header";
import { LiveMap } from "./components/LiveMap";
import { NodeCard } from "./components/NodeCard";
import { ReportDialog } from "./components/ReportDialog";
import { ReportsPanel } from "./components/ReportsPanel";
import { EmptyState, ErrorNote, StatusChip } from "./components/ui";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { usePolling } from "./hooks/usePolling";
import { api, type NodeStatus } from "./lib/api";
import { formatClock, formatDepth, formatRelativeTime } from "./lib/format";

type View = "live" | "admin";

function Portal() {
  const { user, token, ready, signOut } = useAuth();
  const [view, setView] = useState<View>("live");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [reportOpen, setReportOpen] = useState(false);
  const [afterAuth, setAfterAuth] = useState<"report" | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const nodesPoll = usePolling(api.getNodes, 10_000, "nodes");
  const nodes: NodeStatus[] = nodesPoll.data ?? [];

  const selectedNode = nodes.find((node) => node.node_id === selectedId) ?? nodes[0] ?? null;
  const effectiveSelectedId = selectedNode?.node_id ?? null;

  const nodeKey = nodes.map((node) => node.node_id).join(",");
  const forecastsPoll = usePolling(
    () => Promise.all(nodes.map((node) => api.getForecasts(node.node_id))),
    15_000,
    nodeKey,
    nodes.length > 0,
  );

  const detailPoll = usePolling(
    async () => {
      if (effectiveSelectedId === null) return { readings: [], forecasts: [] };
      const [readings, forecasts] = await Promise.all([
        api.getReadings(effectiveSelectedId, 120),
        api.getForecasts(effectiveSelectedId),
      ]);
      return { readings, forecasts };
    },
    10_000,
    effectiveSelectedId,
    effectiveSelectedId !== null,
  );

  const reportsPoll = usePolling(api.getVerifiedReports, 15_000, "reports");

  const refreshReports = reportsPoll.refresh;
  const refreshNodes = nodesPoll.refresh;

  useEffect(() => {
    // Returning from the admin desk must show a just-verified sighting
    // without waiting for the next poll interval.
    if (view === "live") {
      refreshReports();
      refreshNodes();
    }
  }, [view, refreshReports, refreshNodes]);

  const selectedReadings = detailPoll.data?.readings ?? [];
  const selectedForecasts = detailPoll.data?.forecasts ?? [];
  const onlineCount = nodes.filter((node) => node.is_online).length;

  function goSection(id: string) {
    setView("live");
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  }

  function openAuth(mode: "login" | "register" = "login", intent: "report" | null = null) {
    setAuthMode(mode);
    setAfterAuth(intent);
    setAuthOpen(true);
  }

  function openReport() {
    if (!user) {
      openAuth("login", "report");
      return;
    }
    setReportOpen(true);
  }

  function handleAuthenticated() {
    if (afterAuth === "report") {
      setReportOpen(true);
      setAfterAuth(null);
    }
  }

  function requestAuthFromReport() {
    setReportOpen(false);
    openAuth("login", "report");
  }

  const nodeForecasts = forecastsPoll.data ?? [];

  return (
    <div className="min-h-screen">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header
        user={user}
        view={view}
        onOpenReport={openReport}
        onOpenAuth={() => openAuth("login")}
        onSignOut={() => {
          signOut();
          setView("live");
        }}
        onGoLive={() => {
          setView("live");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onGoMethod={() => goSection("method")}
        onGoAdmin={() => {
          setView("admin");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
      <NoticeBar />

      <main id="main">
        {view === "admin" ? (
          <div className="shell pb-20">
            {!ready ? (
              <div className="pt-16 text-[13px] text-muted">Checking your session…</div>
            ) : user?.role === "admin" && token ? (
              <AdminPanel token={token} nodes={nodes} onModerated={reportsPoll.refresh} />
            ) : (
              <div className="mx-auto max-w-[560px] pt-24 text-center">
                <p className="eyebrow">Restricted desk</p>
                <h1 className="display mt-3 text-[48px] leading-none">Administrator sign in</h1>
                <p className="mx-auto mt-4 max-w-[42ch] text-[14px] leading-relaxed text-ink-soft">
                  The verification queue, node health, and model benchmark are limited to the
                  Administrator / VCDRRMO role.
                </p>
                <button type="button" className="btn btn-accent mt-7" onClick={() => openAuth("login")}>
                  Sign in with an administrator account
                </button>
                <p className="mt-4 text-[11px] text-muted">
                  Public registration always creates a motorist account.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Hero ------------------------------------------------------- */}
            <section className="shell pb-14 pt-12 sm:pt-16 lg:pb-20">
              <div className="grid gap-12 lg:grid-cols-[1.02fr_1.08fr] lg:items-end">
                <div className="enter">
                  <p className="eyebrow">MacArthur Highway · Valenzuela City</p>
                  <h1 className="display mt-4 text-[64px] leading-[0.9] sm:text-[80px] lg:text-[92px]">
                    The road,
                    <br />
                    measured in
                    <br />
                    <em className="text-accent">centimetres.</em>
                  </h1>
                  <p className="mt-6 max-w-[46ch] text-[15px] leading-relaxed text-ink-soft">
                    Two ultrasonic nodes sit over the flood choke points at Marulas and Karuhatan.
                    They report water depth, classify the road against MMDA bands, and project the
                    next fifteen to sixty minutes.
                  </p>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <button type="button" className="btn btn-primary" onClick={() => goSection("map")}>
                      Open the live map
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => goSection("method")}>
                      Read the method
                    </button>
                  </div>
                  <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] uppercase tracking-[0.12em] text-muted">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${onlineCount ? "online-dot" : ""}`}
                        style={{
                          background: nodes.length
                            ? onlineCount
                              ? "var(--color-tone-green)"
                              : "var(--color-line-strong)"
                            : "var(--color-line-strong)",
                        }}
                      />
                      {nodes.length ? `${onlineCount} of ${nodes.length} nodes reporting` : "Waiting for nodes"}
                    </span>
                    <span className="text-line-strong" aria-hidden="true">/</span>
                    <span>
                      Refreshed{" "}
                      {nodesPoll.lastUpdated ? formatRelativeTime(nodesPoll.lastUpdated.toISOString()) : "—"}
                    </span>
                  </p>
                </div>

                <div className="enter enter-delay-1">
                  {nodesPoll.error && !nodes.length ? (
                    <ErrorNote message={nodesPoll.error} onRetry={nodesPoll.refresh} />
                  ) : null}

                  {!nodes.length && nodesPoll.loading ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {[0, 1].map((key) => (
                        <div key={key} className="h-[268px] animate-pulse border border-line bg-surface/70" />
                      ))}
                    </div>
                  ) : null}

                  {!nodes.length && !nodesPoll.loading && !nodesPoll.error ? (
                    <EmptyState title="Node directory is empty">
                      The API should seed Node 1 (Marulas) and Node 2 (Karuhatan) on first boot.
                    </EmptyState>
                  ) : null}

                  {nodes.length ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {nodes.map((node, index) => {
                        const next = nodeForecasts[index]?.find((forecast) => forecast.horizon_min === 30) ?? null;
                        return (
                          <NodeCard
                            key={node.node_id}
                            node={node}
                            selected={node.node_id === effectiveSelectedId}
                            onSelect={() => setSelectedId(node.node_id)}
                            nextForecast={next}
                          />
                        );
                      })}
                    </div>
                  ) : null}

                  <div className="mt-4 flex items-center justify-between text-[10px] uppercase tracking-[0.1em] text-muted">
                    <span>Select a node to focus the map and forecast</span>
                    <span className="num">LoRa · 433 MHz</span>
                  </div>
                </div>
              </div>

              <dl className="mt-14 grid grid-cols-2 border-y border-line sm:grid-cols-4">
                {[
                  ["02", "Sensor nodes", "Marulas and Karuhatan"],
                  ["04", "Forecast horizons", "15, 30, 45, 60 minutes"],
                  ["03", "Passability bands", "Green, amber, red"],
                  ["05", "Median pings", "Spike rejection per cycle"],
                ].map(([value, label, detail], index) => (
                  <div
                    key={label}
                    className={`px-4 py-5 sm:px-6 ${index < 3 ? "sm:border-r" : ""} ${
                      index % 2 === 0 ? "border-r sm:border-r" : ""
                    } ${index < 2 ? "border-b sm:border-b-0" : ""} border-line`}
                  >
                    <dt className="text-[9px] uppercase tracking-[0.14em] text-muted">{label}</dt>
                    <dd className="num mt-2 text-[30px] leading-none">{value}</dd>
                    <dd className="mt-2 text-[11px] leading-relaxed text-muted">{detail}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Map -------------------------------------------------------- */}
            <section id="map" className="shell scroll-mt-24 border-t border-line py-14 sm:py-16">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <div>
                  <p className="eyebrow">Live corridor</p>
                  <h2 className="display mt-2 max-w-[18ch] text-[44px] leading-[0.95] sm:text-[58px]">
                    Two choke points, one highway
                  </h2>
                </div>
                <p className="max-w-[44ch] text-[13px] leading-relaxed text-muted">
                  Marker colour follows the latest measured depth. Selecting a marker focuses the
                  forecast, historical series, and verified sightings for that node.
                </p>
              </div>

              <div className="mt-8 grid gap-6 lg:grid-cols-[1.65fr_1fr]">
                <LiveMap nodes={nodes} selectedId={effectiveSelectedId} onSelect={setSelectedId} />

                <aside className="flex flex-col border border-line bg-surface">
                  <div className="border-b border-line p-5">
                    <p className="eyebrow">Focused node</p>
                    {selectedNode ? (
                      <>
                        <div className="mt-3 flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-[16px] font-semibold leading-tight">
                              {selectedNode.location_name}
                            </h3>
                            <p className="mt-1 font-mono text-[10px] text-muted">{selectedNode.node_code}</p>
                          </div>
                          <StatusChip status={selectedNode.passability_status} />
                        </div>
                        <div className="mt-5 flex items-end gap-2">
                          <span className="num text-[54px] leading-[0.8] tracking-[-0.06em]">
                            {formatDepth(selectedNode.latest_depth_cm)}
                          </span>
                          <span className="mb-1 text-[12px] text-muted">cm</span>
                        </div>
                        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[11px]">
                          <div>
                            <dt className="uppercase tracking-[0.1em] text-muted">Rainfall</dt>
                            <dd className="num mt-1 text-[13px]">
                              {selectedNode.rainfall_mm === null ? "—" : `${selectedNode.rainfall_mm.toFixed(1)} mm`}
                            </dd>
                          </div>
                          <div>
                            <dt className="uppercase tracking-[0.1em] text-muted">Last reading</dt>
                            <dd className="mt-1 text-[13px]">
                              {formatRelativeTime(selectedNode.last_seen)}
                            </dd>
                          </div>
                          <div>
                            <dt className="uppercase tracking-[0.1em] text-muted">Mount height</dt>
                            <dd className="num mt-1 text-[13px]">{selectedNode.mount_height_cm.toFixed(0)} cm</dd>
                          </div>
                          <div>
                            <dt className="uppercase tracking-[0.1em] text-muted">Link</dt>
                            <dd className="mt-1 text-[13px]">
                              {selectedNode.is_online ? "Reporting" : "No signal"}
                            </dd>
                          </div>
                        </dl>
                      </>
                    ) : (
                      <p className="mt-3 text-[13px] text-muted">Select a node on the map.</p>
                    )}
                  </div>

                  <div className="border-b border-line p-5">
                    <p className="eyebrow">Switch focus</p>
                    <div className="mt-3 grid gap-2">
                      {nodes.map((node) => (
                        <button
                          key={node.node_id}
                          type="button"
                          onClick={() => setSelectedId(node.node_id)}
                          aria-pressed={node.node_id === effectiveSelectedId}
                          className={`flex items-center justify-between border px-3 py-2.5 text-left text-[12px] transition-colors ${
                            node.node_id === effectiveSelectedId
                              ? "border-ink bg-paper/70"
                              : "border-line hover:border-line-strong"
                          }`}
                        >
                          <span>{node.location_name}</span>
                          <span className="num text-[11px] text-muted">{formatDepth(node.latest_depth_cm)} cm</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-5">
                    <p className="eyebrow">Recent readings</p>
                    {selectedReadings.length ? (
                      <ul className="mt-3 divide-y divide-line">
                        {selectedReadings.slice(-4).reverse().map((reading) => (
                          <li key={reading.reading_id} className="flex items-center justify-between py-2 text-[11px]">
                            <span className="text-muted">{formatClock(reading.recorded_at)}</span>
                            <span className="num">{formatDepth(reading.water_depth_cm)} cm</span>
                            <span className="text-[10px] text-muted">{reading.passability_status.split(" / ")[0]}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[12px] leading-relaxed text-muted">
                        No readings yet for this node.
                      </p>
                    )}
                  </div>
                </aside>
              </div>
            </section>

            {/* Forecast -------------------------------------------------- */}
            <section id="forecast" className="shell scroll-mt-24 border-t border-line py-14 sm:py-16">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <div>
                  <p className="eyebrow">Quantile nowcast</p>
                  <h2 className="display mt-2 max-w-[19ch] text-[44px] leading-[0.95] sm:text-[58px]">
                    Fifteen to sixty minutes ahead
                  </h2>
                </div>
                <p className="max-w-[46ch] text-[13px] leading-relaxed text-muted">
                  The 10th and 90th percentiles bracket the median forecast. Where that band crosses
                  15 cm or 40 cm, the road status is expected to change.
                </p>
              </div>
              <div className="mt-8">
                <ForecastChart
                  node={selectedNode}
                  readings={selectedReadings}
                  forecasts={selectedForecasts}
                  loading={detailPoll.loading}
                  error={detailPoll.error}
                  onRetry={detailPoll.refresh}
                />
              </div>
            </section>

            {/* Reports --------------------------------------------------- */}
            <section id="reports" className="shell scroll-mt-24 border-t border-line py-14 sm:py-16">
              <ReportsPanel
                reports={reportsPoll.data ?? []}
                nodes={nodes}
                loading={reportsPoll.loading}
                error={reportsPoll.error}
                onRetry={reportsPoll.refresh}
              />
            </section>

            {/* Method ---------------------------------------------------- */}
            <section id="method" className="scroll-mt-24 border-t border-line bg-paper-deep/40 py-14 sm:py-16">
              <div className="shell">
                <div className="max-w-[64ch]">
                  <p className="eyebrow">Method</p>
                  <h2 className="display mt-2 text-[44px] leading-[0.95] sm:text-[58px]">
                    How a number becomes a road status
                  </h2>
                  <p className="mt-4 text-[14px] leading-relaxed text-ink-soft">
                    Every displayed value is either a stored sensor reading or a model output
                    computed from one. The portal does not interpolate a reading for an offline node;
                    it shows the last measurement and the time it arrived.
                  </p>
                </div>

                <ol className="mt-10 grid gap-0 border-y border-line md:grid-cols-3">
                  {[
                    {
                      n: "01",
                      title: "Sense",
                      body:
                        "An ESP32 node takes five ultrasonic pings, keeps the median to reject echo spikes, and computes depth as mounting height minus the air gap. The SX1278 radio sends the packet to the gateway.",
                    },
                    {
                      n: "02",
                      title: "Forecast",
                      body:
                        "The backend fuses recent depth with Open-Meteo hourly rainfall. A 1-layer Quantile-GRU with 32 hidden units and Pinball Loss emits 10th, 50th, and 90th percentile depths at 15, 30, 45, and 60 minutes.",
                    },
                    {
                      n: "03",
                      title: "Verify",
                      body:
                        "Registered motorists submit what they see. Each sighting enters as pending and is checked by an administrator before it appears beside the sensor record on the public map.",
                    },
                  ].map((step, index) => (
                    <li
                      key={step.n}
                      className={`p-6 md:p-8 ${index < 2 ? "border-b border-line md:border-b-0 md:border-r" : ""}`}
                    >
                      <p className="num text-[11px] text-muted">{step.n}</p>
                      <h3 className="display mt-3 text-[30px] leading-none">{step.title}</h3>
                      <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">{step.body}</p>
                    </li>
                  ))}
                </ol>

                <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
                  <div>
                    <h3 className="display text-[32px] leading-none">MMDA-aligned thresholds</h3>
                    <p className="mt-3 max-w-[46ch] text-[13px] leading-relaxed text-muted">
                      Both measured and forecast median depths map to the same three motorist-facing
                      statuses.
                    </p>
                    <div className="mt-5 overflow-x-auto border border-line bg-surface">
                      <table className="w-full border-collapse text-left text-[12px]">
                        <thead>
                          <tr className="border-b border-line bg-paper/60 text-[9px] uppercase tracking-[0.12em] text-muted">
                            <th className="px-4 py-3 font-semibold">Depth</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                            <th className="px-4 py-3 font-semibold">Road meaning</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            ["0–<15 cm", "Passable to light vehicles", "Motorcycles, sedans, all vehicles", "var(--color-tone-green)"],
                            ["15–40 cm", "Trucks only / caution", "Avoid low-clearance light vehicles", "var(--color-tone-amber)"],
                            [">40 cm", "Submerged / not passable", "Impassable to light traffic", "var(--color-tone-red)"],
                          ].map(([depth, status, meaning, color]) => (
                            <tr key={status} className="border-b border-line last:border-0">
                              <td className="num px-4 py-3">{depth}</td>
                              <td className="px-4 py-3">
                                <span className="flex items-center gap-2 font-semibold">
                                  <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />
                                  {status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-muted">{meaning}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="border border-line bg-surface p-6 sm:p-8">
                    <p className="eyebrow">Evaluation and limits</p>
                    <h3 className="display mt-2 text-[32px] leading-none">What this prototype is not</h3>
                    <div className="mt-4 space-y-3 text-[13px] leading-relaxed text-ink-soft">
                      <p>
                        Hardware accuracy is validated in a controlled water container across all
                        three depth bands, not by permanent unattended mounting on a national highway.
                      </p>
                      <p>
                        The forecasting core is benchmarked on held-out Valenzuela storm events.
                        Administrators can read the computed MAE, RMSE, threshold detection, alert
                        lead time, and 80% interval coverage in the Admin desk. No benchmark figure is
                        printed on this public page.
                      </p>
                      <p>
                        The system excludes native mobile apps, automated rerouting, SMS
                        broadcasting, and official emergency dispatch integration. It supplements,
                        and never replaces, local government advisories.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer onGoMethod={() => goSection("method")} />

      <AuthDialog
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          setAfterAuth(null);
        }}
        initialMode={authMode}
        onAuthenticated={handleAuthenticated}
      />
      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        nodes={nodes}
        defaultNodeId={effectiveSelectedId}
        onRequestAuth={requestAuthFromReport}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Portal />
    </AuthProvider>
  );
}
