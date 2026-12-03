"""MMDA-aligned street passability classification (SPECS.md §4.3)."""

from __future__ import annotations

PASSABLE = "Passable to Light Vehicles"
TRUCKS_ONLY = "Trucks Only / Caution"
SUBMERGED = "Submerged / Not Passable"

PASSABILITY_STATUSES = (PASSABLE, TRUCKS_ONLY, SUBMERGED)


def classify_passability(water_depth_cm: float) -> str:
    """Map a depth in centimetres onto the three MMDA passability bands."""
    if water_depth_cm < 15.0:
        return PASSABLE
    if water_depth_cm <= 40.0:
        return TRUCKS_ONLY
    return SUBMERGED
