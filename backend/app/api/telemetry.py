"""Gateway telemetry ingestion (protected by X-Gateway-Key)."""

from __future__ import annotations

import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import SensorNode, WaterReading
from ..schemas import ReadingOut, TelemetryIn
from ..services.forecasting import generate_forecasts
from ..services.passability import classify_passability
from ..services.weather import fetch_current_rainfall

router = APIRouter(tags=["telemetry"])


def require_gateway_key(
    request: Request,
    x_gateway_key: str | None = Header(default=None, alias="X-Gateway-Key"),
) -> None:
    expected = request.app.state.settings.gateway_api_key
    if not x_gateway_key or not secrets.compare_digest(x_gateway_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Gateway-Key gateway credential",
        )


@router.post(
    "/telemetry",
    response_model=ReadingOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_gateway_key)],
)
def ingest_telemetry(
    payload: TelemetryIn,
    request: Request,
    session: Session = Depends(get_db),
):
    settings = request.app.state.settings
    node = session.execute(
        select(SensorNode).where(SensorNode.node_code == payload.node_code)
    ).scalar_one_or_none()
    if node is None:
        raise HTTPException(status_code=404, detail="Unknown sensor node_code")
    if not node.is_active:
        raise HTTPException(status_code=409, detail="Sensor node is inactive")

    recorded_at = payload.recorded_at or datetime.now(UTC)
    if recorded_at.tzinfo is None:
        recorded_at = recorded_at.replace(tzinfo=UTC)

    rainfall_mm = fetch_current_rainfall(settings)
    reading = WaterReading(
        node_id=node.node_id,
        water_depth_cm=float(payload.water_depth_cm),
        rainfall_mm=rainfall_mm,
        passability_status=classify_passability(payload.water_depth_cm),
        recorded_at=recorded_at,
    )
    session.add(reading)
    session.commit()
    session.refresh(reading)

    generate_forecasts(
        session,
        node,
        current_depth_cm=reading.water_depth_cm,
        rainfall_mm=reading.rainfall_mm,
        settings=settings,
        issued_at=recorded_at,
    )
    return reading
