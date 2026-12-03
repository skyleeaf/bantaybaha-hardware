"""Phase 3 — JWT auth, motorist confirmations, admin verification."""

from __future__ import annotations

from tests.conftest import auth_header

PASSABLE = "Passable to Light Vehicles"
TRUCKS = "Trucks Only / Caution"
SUBMERGED = "Submerged / Not Passable"


def _node_id(client, code="NODE_MARULAS_01") -> int:
    return {n["node_code"]: n["node_id"] for n in client.get("/api/nodes").json()}[code]


def test_register_creates_motorist_with_hashed_password(client, db_session):
    from app.models import User

    response = client.post(
        "/api/auth/register",
        json={"username": "rider_01", "password": "a-strong-passphrase"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["role"] == "motorist"
    assert "password" not in response.json()

    saved = db_session.query(User).filter_by(username="rider_01").one()
    assert saved.password_hash != "a-strong-passphrase"
    assert saved.password_hash.startswith("$2")


def test_register_rejects_duplicate_username(client):
    payload = {"username": "rider_02", "password": "another-passphrase"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409


def test_register_cannot_choose_admin_role(client, db_session):
    from app.models import User

    response = client.post(
        "/api/auth/register",
        json={"username": "sneaky", "password": "long-enough-pass", "role": "admin"},
    )
    assert response.status_code == 201
    assert db_session.query(User).filter_by(username="sneaky").one().role == "motorist"


def test_login_rejects_wrong_password(client, motorist_token):
    response = client.post(
        "/api/auth/login",
        json={"username": "motorist_ana", "password": "wrong-password"},
    )
    assert response.status_code == 401


def test_me_returns_authenticated_role(client, motorist_token, admin_token):
    motorist = client.get("/api/auth/me", headers=auth_header(motorist_token))
    assert motorist.status_code == 200
    assert motorist.json()["role"] == "motorist"

    admin = client.get("/api/auth/me", headers=auth_header(admin_token))
    assert admin.status_code == 200
    assert admin.json()["role"] == "admin"


def test_guest_cannot_submit_report(client):
    response = client.post(
        "/api/reports",
        json={"node_id": _node_id(client), "reported_status": PASSABLE},
    )
    assert response.status_code == 401


def test_admin_cannot_submit_motorist_report(client, admin_token):
    response = client.post(
        "/api/reports",
        json={"node_id": _node_id(client), "reported_status": TRUCKS},
        headers=auth_header(admin_token),
    )
    assert response.status_code == 403


def test_motorist_report_is_saved_as_pending_and_hidden_from_public(client, motorist_token):
    node_id = _node_id(client)
    created = client.post(
        "/api/reports",
        json={
            "node_id": node_id,
            "reported_status": TRUCKS,
            "remarks": "Knee-deep near the corner, slow for sedans.",
        },
        headers=auth_header(motorist_token),
    )
    assert created.status_code == 201, created.text
    assert created.json()["verification_status"] == "pending"

    public = client.get("/api/reports?status=verified").json()
    assert public == []

    illegal = client.get("/api/reports?status=pending")
    assert illegal.status_code in (400, 403)
    assert illegal.json() != []


def test_only_admin_can_list_pending_and_verify(client, motorist_token, admin_token):
    node_id = _node_id(client)
    report_id = client.post(
        "/api/reports",
        json={"node_id": node_id, "reported_status": SUBMERGED},
        headers=auth_header(motorist_token),
    ).json()["report_id"]

    forbidden = client.get("/api/admin/reports/pending", headers=auth_header(motorist_token))
    assert forbidden.status_code == 403

    pending = client.get("/api/admin/reports/pending", headers=auth_header(admin_token))
    assert pending.status_code == 200
    assert [r["report_id"] for r in pending.json()] == [report_id]

    verified = client.patch(
        f"/api/admin/reports/{report_id}/verify",
        json={"verification_status": "verified"},
        headers=auth_header(admin_token),
    )
    assert verified.status_code == 200
    assert verified.json()["verification_status"] == "verified"

    public = client.get("/api/reports?status=verified").json()
    assert [r["report_id"] for r in public] == [report_id]


def test_rejected_report_never_appears_publicly(client, motorist_token, admin_token):
    node_id = _node_id(client)
    report_id = client.post(
        "/api/reports",
        json={"node_id": node_id, "reported_status": PASSABLE},
        headers=auth_header(motorist_token),
    ).json()["report_id"]

    client.patch(
        f"/api/admin/reports/{report_id}/verify",
        json={"verification_status": "rejected"},
        headers=auth_header(admin_token),
    )
    assert client.get("/api/reports?status=verified").json() == []
    pending = client.get("/api/admin/reports/pending", headers=auth_header(admin_token)).json()
    assert pending == []


def test_verify_rejects_invalid_status_and_unknown_report(client, admin_token):
    bad = client.patch(
        "/api/admin/reports/99999/verify",
        json={"verification_status": "verified"},
        headers=auth_header(admin_token),
    )
    assert bad.status_code == 404

    body = client.patch(
        "/api/admin/reports/99999/verify",
        json={"verification_status": "approved"},
        headers=auth_header(admin_token),
    )
    assert body.status_code == 422
