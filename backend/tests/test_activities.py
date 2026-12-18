"""Activities API tests: CRUD, filters, exactly-one-of contact/deal."""

from backend.database import engine
from backend import models


def _count(table):
    with engine.connect() as conn:
        return len(conn.execute(table.select()).mappings().all())


def _active_count(table):
    with engine.connect() as conn:
        return len(
            conn.execute(table.select().where(table.c.deleted_at.is_(None)))
            .mappings()
            .all()
        )


def test_create_activity_requires_exactly_one_of_contact_or_deal(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
        },
    ).json()

    # Neither set -> error.
    resp = client.post("/api/activities", json={"type": "note", "description": "hi"})
    assert resp.status_code == 400
    assert "fix" in resp.json()["detail"]

    # Both set -> error.
    resp = client.post(
        "/api/activities",
        json={
            "contact_id": contact["id"],
            "deal_id": deal["id"],
            "type": "note",
            "description": "hi",
        },
    )
    assert resp.status_code == 400
    assert "fix" in resp.json()["detail"]

    # contact only -> ok.
    resp = client.post(
        "/api/activities",
        json={"contact_id": contact["id"], "type": "call", "description": "call"},
    )
    assert resp.status_code == 201
    assert resp.json()["contact_id"] == contact["id"]
    assert resp.json()["deal_id"] is None

    # deal only -> ok.
    resp = client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "email", "description": "email"},
    )
    assert resp.status_code == 201
    assert resp.json()["deal_id"] == deal["id"]
    assert resp.json()["contact_id"] is None


def test_list_activities_filter_by_contact_and_deal(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
        },
    ).json()
    client.post(
        "/api/activities",
        json={
            "contact_id": contact["id"],
            "type": "call",
            "description": "call for Dana",
        },
    )
    client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "note", "description": "note for deal"},
    )

    resp = client.get(f"/api/activities?contact_id={contact['id']}")
    assert resp.status_code == 200
    assert all(a["contact_id"] == contact["id"] for a in resp.json())
    assert len(resp.json()) == 1

    resp = client.get(f"/api/activities?deal_id={deal['id']}")
    assert resp.status_code == 200
    assert all(a["deal_id"] == deal["id"] for a in resp.json())
    assert len(resp.json()) == 1


def test_update_and_soft_delete_activity(client):
    contact = client.post(
        "/api/contacts",
        json={
            "organization_id": client.post(
                "/api/organizations", json={"name": "Acme"}
            ).json()["id"],
            "name": "Dana",
            "status": "lead",
        },
    ).json()
    activity = client.post(
        "/api/activities",
        json={
            "contact_id": contact["id"],
            "type": "call",
            "description": "call",
            "done": False,
        },
    ).json()

    resp = client.patch(f"/api/activities/{activity['id']}", json={"done": True})
    assert resp.status_code == 200
    assert resp.json()["done"] is True

    resp = client.delete(f"/api/activities/{activity['id']}")
    assert resp.status_code == 200
    assert resp.json()["activity"]["deleted_at"] is not None
    assert _active_count(models.activities) == 0


def test_delete_already_soft_deleted_activity(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()
    activity = client.post(
        "/api/activities",
        json={
            "contact_id": contact["id"],
            "type": "call",
            "description": "call",
            "done": False,
        },
    ).json()

    client.delete(f"/api/activities/{activity['id']}")
    # Already soft-deleted: deleting again is a 404, not a silent overwrite of
    # deleted_at.
    resp = client.delete(f"/api/activities/{activity['id']}")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]
