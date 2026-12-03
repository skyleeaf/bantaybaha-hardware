"""Public node directory and telemetry history endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Forecast, SensorNode, WaterReading
from ..schemas import ForecastOut, NodeStatusOut, ReadingOut

router = APIRouter(tags=["nodes"])


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def _latest_reading(session: Session, node_id: int) -> WaterReading | None:
    return session.execute(
        select(WaterReading)
        .where(WaterReading.node_id == node_id)
        .order_by(WaterReading.recorded_at.desc(), WaterReading.reading_id.desc())
        .limit(1)
    ).scalar_one_or_none()


@router.get("/nodes", response_model=list[NodeStatusOut])
def list_nodes(request: Request, session: Session = Depends(get_db)):
    settings = request.app.state.settings
    window = timedelta(minutes=settings.node_online_window_minutes)
    now = datetime.now(UTC)

    nodes = session.execute(select(SensorNode).order_by(SensorNode.node_id)).scalars().all()
    payload: list[NodeStatusOut] = []
    for node in nodes:
        reading = _latest_reading(session, node.node_id)
        last_seen = _aware(reading.recorded_at) if reading else None
        out = NodeStatusOut.model_validate(node)
        if reading is not None:
            out.latest_depth_cm = reading.water_depth_cm
            out.rainfall_mm = reading.rainfall_mm
            out.passability_status = reading.passability_status
            out.last_seen = last_seen
            out.is_online = bool(last_seen and now - last_seen <= window)
        payload.append(out)
    return payload


@router.get("/nodes/{node_id}/readings", response_model=list[ReadingOut])
def node_readings(
    node_id: int,
    limit: int = Query(default=120, ge=1, le=1000),
    session: Session = Depends(get_db),
):
    _require_node(session, node_id)
    rows = (
        session.execute(
            select(WaterReading)
            .where(WaterReading.node_id == node_id)
            .order_by(WaterReading.recorded_at.desc(), WaterReading.reading_id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return list(reversed(rows))


@router.get("/nodes/{node_id}/forecasts", response_model=list[ForecastOut])
def node_forecasts(node_id: int, session: Session = Depends(get_db)):
    _require_node(session, node_id)
    latest_issued = session.execute(
        select(Forecast.issued_at)
        .where(Forecast.node_id == node_id)
        .order_by(Forecast.issued_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if latest_issued is None:
        return []
    rows = (
        session.execute(
            select(Forecast)
            .where(Forecast.node_id == node_id, Forecast.issued_at == latest_issued)
            .order_by(Forecast.horizon_min)
        )
        .scalars()
        .all()
    )
    return list(rows)


def _require_node(session: Session, node_id: int) -> SensorNode:
    node = session.get(SensorNode, node_id)
    if node is None:
        raise HTTPException(status_code=404, detail="Sensor node not found")
    return node
