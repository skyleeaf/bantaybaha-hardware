"""Administrator / VCDRRMO endpoints: report moderation and benchmarks."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import require_role
from ..models import CrowdReport
from ..schemas import ReportOut, VerifyIn

router = APIRouter(prefix="/admin", tags=["admin"])

VALID_DECISIONS = ("verified", "rejected")


@router.get(
    "/reports/pending",
    response_model=list[ReportOut],
    dependencies=[Depends(require_role("admin"))],
)
def list_pending(session: Session = Depends(get_db)):
    rows = (
        session.execute(
            select(CrowdReport)
            .where(CrowdReport.verification_status == "pending")
            .order_by(CrowdReport.created_at.asc(), CrowdReport.report_id.asc())
        )
        .scalars()
        .all()
    )
    return list(rows)


@router.patch(
    "/reports/{report_id}/verify",
    response_model=ReportOut,
    dependencies=[Depends(require_role("admin"))],
)
def verify_report(
    report_id: int,
    payload: VerifyIn,
    session: Session = Depends(get_db),
):
    if payload.verification_status not in VALID_DECISIONS:
        raise HTTPException(
            status_code=422,
            detail=f"verification_status must be one of {list(VALID_DECISIONS)}",
        )
    report = session.get(CrowdReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    report.verification_status = payload.verification_status
    session.commit()
    session.refresh(report)
    return report


@router.get("/benchmarks", dependencies=[Depends(require_role("admin"))])
def benchmarks(request: Request):
    path = Path(request.app.state.settings.ml_benchmark_path)
    if not path.is_file():
        raise HTTPException(
            status_code=503,
            detail=(
                "No benchmark artifact yet. Run `python -m ml.train` to train the "
                "Quantile-GRU and compute held-out storm metrics."
            ),
        )
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)
