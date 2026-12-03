#!/usr/bin/env python3
"""Software sensor simulator for tabletop/CI demonstrations.

Replays a smooth rising-then-receding water-container profile against
``POST /api/telemetry`` so ingestion, forecasting, charts and the map can be
tested end-to-end when the physical ESP32 nodes are disconnected.

Examples
--------
    python firmware/sim_node.py --node NODE_MARULAS_01 --peak 55
    python firmware/sim_node.py --node NODE_KARUHATAN_02 --peak 30 --speed 8
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import UTC, datetime

DEFAULT_URL = os.environ.get("BANTAYBAHA_API_URL", "http://localhost:8000")
DEFAULT_KEY = os.environ.get("GATEWAY_API_KEY", "")


def rising_receding_profile(
    duration_s: float = 120.0,
    peak_cm: float = 55.0,
    interval_s: float = 5.0,
) -> list[dict]:
    """Triangular fill/drain curve sampled at ``interval_s`` seconds.

    The container fills for the first half of the run and drains for the
    second half. Depths never go below zero and the peak is reached at the
    midpoint.
    """
    if duration_s <= 0 or interval_s <= 0 or peak_cm < 0:
        raise ValueError("duration_s and interval_s must be positive; peak_cm >= 0")

    half = duration_s / 2.0
    samples: list[dict] = []
    elapsed = 0.0
    while elapsed < duration_s:
        if elapsed <= half:
            depth = peak_cm * (elapsed / half) if half else peak_cm
        else:
            depth = peak_cm * (1.0 - (elapsed - half) / half)
        samples.append(
            {
                "t_offset_s": elapsed,
                "water_depth_cm": round(max(0.0, depth), 2),
                "recorded_at": None,
            }
        )
        elapsed += interval_s
    return samples


def build_payload(node_code: str, depth_cm: float, mount_height_cm: float = 200.0) -> dict:
    air_gap = max(0.0, mount_height_cm - depth_cm)
    return {
        "node_code": node_code,
        "water_depth_cm": round(depth_cm, 2),
        "air_gap_cm": round(air_gap, 2),
        "rssi": -68,
        "battery_v": 3.95,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="BantayBaha software sensor simulator")
    parser.add_argument("--url", default=DEFAULT_URL, help="FastAPI base URL")
    parser.add_argument("--key", default=DEFAULT_KEY, help="X-Gateway-Key value")
    parser.add_argument("--node", default="NODE_MARULAS_01", help="node_code to emulate")
    parser.add_argument("--peak", type=float, default=55.0, help="peak depth in cm")
    parser.add_argument("--duration", type=float, default=120.0, help="total run seconds")
    parser.add_argument("--interval", type=float, default=5.0, help="seconds between samples")
    parser.add_argument(
        "--speed", type=float, default=1.0, help="playback speed multiplier (8 = 8x faster)"
    )
    parser.add_argument("--mount-height", type=float, default=200.0)
    parser.add_argument("--once", action="store_true", help="send one reading and exit")
    args = parser.parse_args(argv)

    if not args.key:
        print(
            "error: no gateway key. Pass --key or set GATEWAY_API_KEY.",
            file=sys.stderr,
        )
        return 2
    try:
        import requests
    except ImportError:
        print("error: the 'requests' package is required", file=sys.stderr)
        return 2

    samples = (
        [{"water_depth_cm": args.peak, "t_offset_s": 0.0}]
        if args.once
        else rising_receding_profile(args.duration, args.peak, args.interval)
    )

    endpoint = args.url.rstrip("/") + "/api/telemetry"
    headers = {"X-Gateway-Key": args.key}
    for sample in samples:
        payload = build_payload(args.node, sample["water_depth_cm"], args.mount_height)
        try:
            response = requests.post(endpoint, json=payload, headers=headers, timeout=10)
            stamp = datetime.now(UTC).strftime("%H:%M:%S")
            if response.status_code == 201:
                body = response.json()
                print(
                    f"[{stamp}] {payload['node_code']} "
                    f"{body['water_depth_cm']:.1f} cm -> {body['passability_status']}"
                )
            else:
                print(
                    f"[{stamp}] rejected ({response.status_code}): {response.text}",
                    file=sys.stderr,
                )
        except Exception as exc:
            print(f"request failed: {exc}", file=sys.stderr)
        if not args.once and args.speed > 0:
            time.sleep(args.interval / args.speed)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
