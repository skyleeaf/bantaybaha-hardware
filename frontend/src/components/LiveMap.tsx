import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

import type { NodeStatus } from "../lib/api";
import { formatDepth, formatRelativeTime, statusLabel, statusTone } from "../lib/format";
import { StatusChip } from "./ui";

function MapFocus({ nodes, node }: { nodes: NodeStatus[]; node: NodeStatus | null }) {
  const map = useMap();
  const lastFocusId = useRef<number | null>(null);
  const initialized = useRef(false);
  const absorbedInitialSelection = useRef(false);

  useEffect(() => {
    if (!nodes.length) return;
    // First load: frame both choke points with room for the 150px pin
    // labels and the legend. Deliberate focus changes after that fly in.
    if (!initialized.current) {
      initialized.current = true;
      map.fitBounds(
        L.latLngBounds(nodes.map((entry) => [entry.latitude, entry.longitude])),
        {
          paddingTopLeft: [88, 92],
          paddingBottomRight: [88, 122],
          maxZoom: 14,
        },
      );
    }
    if (!node) return;
    if (!absorbedInitialSelection.current) {
      absorbedInitialSelection.current = true;
      lastFocusId.current = node.node_id;
      return;
    }
    if (node.node_id === lastFocusId.current) return;
    lastFocusId.current = node.node_id;
    map.flyTo([node.latitude, node.longitude], 15, { duration: 0.7 });
  }, [map, nodes, node]);
  return null;
}

function pinIcon(node: NodeStatus, selected: boolean) {
  const tone = statusTone(node.passability_status);
  const depth = formatDepth(node.latest_depth_cm);
  const label = statusLabel(node.passability_status);
  return L.divIcon({
    className: "",
    html: `<div class="map-pin map-pin--${tone}${selected ? " map-pin--selected" : ""}">
      <span class="map-pin__label">${depth} cm · ${label}</span>
      <span class="map-pin__stem"></span>
      <span class="map-pin__dot"></span>
    </div>`,
    iconSize: [150, 58],
    iconAnchor: [75, 54],
    popupAnchor: [0, -50],
  });
}

export function LiveMap({
  nodes,
  selectedId,
  onSelect,
}: {
  nodes: NodeStatus[];
  selectedId: number | null;
  onSelect: (nodeId: number) => void;
}) {
  const markers = useMemo(
    () =>
      nodes.map((node) => ({
        node,
        icon: pinIcon(node, node.node_id === selectedId),
      })),
    [nodes, selectedId],
  );
  const selected = nodes.find((node) => node.node_id === selectedId) ?? null;

  return (
    <div className="relative h-[430px] w-full overflow-hidden border border-line bg-paper-deep sm:h-[560px]">
      <MapContainer
        center={[14.6724, 120.9807]}
        zoom={13}
        scrollWheelZoom={false}
        className="h-full w-full"
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapFocus nodes={nodes} node={selected} />
        {markers.map(({ node, icon }) => (
          <Marker
            key={node.node_id}
            position={[node.latitude, node.longitude]}
            icon={icon}
            eventHandlers={{ click: () => onSelect(node.node_id) }}
            title={`${node.location_name} — ${formatDepth(node.latest_depth_cm)} cm`}
          >
            <Popup>
              <div className="min-w-[220px]">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {node.node_code}
                </p>
                <p className="mt-1 font-semibold">{node.location_name}</p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="num text-[24px]">{formatDepth(node.latest_depth_cm)} cm</span>
                  <StatusChip status={node.passability_status} />
                </div>
                <p className="mt-2 text-[11px] text-muted">
                  {node.is_online ? "Reporting" : "No signal"} · {formatRelativeTime(node.last_seen)}
                </p>
                <button
                  type="button"
                  onClick={() => onSelect(node.node_id)}
                  className="btn btn-outline mt-3 min-h-[44px] w-full px-3 text-[12px]"
                >
                  Open forecast
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <div className="pointer-events-none absolute bottom-3 left-3 z-[500] border border-line bg-surface/95 px-3 py-2 backdrop-blur">
        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
          MMDA passability
        </p>
        <ul className="mt-1.5 space-y-1 text-[10px] text-ink-soft">
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ background: "var(--color-tone-green)" }} />
            0–15 cm · passable
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ background: "var(--color-tone-amber)" }} />
            15–40 cm · trucks only
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ background: "var(--color-tone-red)" }} />
            &gt;40 cm · submerged
          </li>
        </ul>
      </div>

      {nodes.length === 0 ? (
        <div className="absolute inset-0 z-[400] flex items-center justify-center bg-paper/70 p-6 backdrop-blur-sm">
          <p className="max-w-[36ch] text-center text-[13px] text-ink-soft">
            Waiting for the sensor directory. Check that the API is running at{" "}
            <span className="font-mono text-[12px]">{import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"}</span>.
          </p>
        </div>
      ) : null}
    </div>
  );
}
