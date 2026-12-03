"""Crowdsourced motorist confirmations (public read of verified only)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import require_role
from ..models import CrowdReport, SensorNode, User
from ..schemas import ReportIn, ReportOut
from ..services.passability import PASSABILITY_STATUSES

public_router = APIRouter(tags=["reports"])
motorist_router = APIRouter(tags=["reports"])


@public_router.get("/reports", response_model=list[ReportOut])
def list_verified_reports(
    status_filter: str = Query(default="verified", alias="status"),
    session: Session = Depends(get_db),
):
    if status_filter != "verified":
        raise HTTPException(
            status_code=400,
            detail="Public report listing only exposes status=verified",
        )
    rows = (
        session.execute(
            select(CrowdReport)
            .where(CrowdReport.verification_status == "verified")
            .order_by(CrowdReport.created_at.desc(), CrowdReport.report_id.desc())
            .limit(100)
        )
        .scalars()
        .all()
    )
    return list(rows)


@motorist_router.post("/reports", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def submit_report(
    payload: ReportIn,
    user: User = Depends(require_role("motorist")),
    session: Session = Depends(get_db),
):
    if payload.reported_status not in PASSABILITY_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"reported_status must be one of {list(PASSABILITY_STATUSES)}",
        )
    node = session.get(SensorNode, payload.node_id)
    if node is None:
        raise HTTPException(status_code=404, detail="Sensor node not found")

    report = CrowdReport(
        node_id=node.node_id,
        user_id=user.user_id,
        reported_status=payload.reported_status,
        remarks=payload.remarks,
        verification_status="pending",
    )
    session.add(report)
    session.commit()
    session.refresh(report)
    return report
