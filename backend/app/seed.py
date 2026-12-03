"""Deterministic seed data: the two MacArthur Highway choke points and admin."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import Settings
from .models import SensorNode, User
from .security import hash_password

SEED_NODES = (
    {
        "node_code": "NODE_MARULAS_01",
        "location_name": "MacArthur Hwy — Barangay Marulas",
        "latitude": 14.6567,
        "longitude": 120.9833,
        "mount_height_cm": 200.0,
        "is_active": True,
    },
    {
        "node_code": "NODE_KARUHATAN_02",
        "location_name": "MacArthur Hwy — Barangay Karuhatan",
        "latitude": 14.6880,
        "longitude": 120.9780,
        "mount_height_cm": 200.0,
        "is_active": True,
    },
)


def seed_default_nodes(session: Session) -> None:
    existing = {code for (code,) in session.execute(select(SensorNode.node_code)).all()}
    for payload in SEED_NODES:
        if payload["node_code"] not in existing:
            session.add(SensorNode(**payload))
    session.commit()


def seed_admin(session: Session, settings: Settings) -> User:
    admin = session.execute(
        select(User).where(User.username == settings.admin_username)
    ).scalar_one_or_none()
    if admin is None:
        admin = User(
            username=settings.admin_username,
            password_hash=hash_password(settings.admin_password),
            role="admin",
        )
        session.add(admin)
        session.commit()
        session.refresh(admin)
    return admin


def seed_all(session: Session, settings: Settings) -> None:
    seed_default_nodes(session)
    seed_admin(session, settings)
