"""Recycle bin tests: list soft-deleted, restore, purge."""

from backend.database import engine
from backend import models


def _count(table):
    with engine.connect() as conn:
        return len(conn.execute(table.select()).mappings().all())


def _active_count(table):
    with engine.connect() as conn:
        return len(
            conn.execute(table.select().where(table.c.deleted_at.is_(None))).mappings().all()
        )


def test_recycle_bin_lists_soft_deleted(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.delete(f"/api/organizations/{org['id']}")

    resp = client.get("/api/recycle-bin")
    assert resp.status_code == 200
    assert len(resp.json()["organizations"]) == 1
    assert resp.json()["organizations"][0]["id"] == org["id"]


def test_restore_organization_restores_linked_records(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"organization_id": org["id"], "name": "Dana", "status": "lead"}
    ).json()
    deal = client.post(
        "/api/deals",
        json={"organization_id": org["id"], "contact_id": contact["id"], "name": "D", "stage": "new", "value_cents": 1000, "probability": 10},
    ).json()
    client.post("/api/activities", json={"contact_id": contact["id"], "type": "call", "description": "hi"})
    client.post("/api/activities", json={"deal_id": deal["id"], "type": "note", "description": "note"})

    # Delete the org (cascade soft-deletes everything).
    client.delete(f"/api/organizations/{org['id']}")
    assert _active_count(models.organizations) == 0
    assert _active_count(models.contacts) == 0
    assert _active_count(models.deals) == 0
    assert _active_count(models.activities) == 0

    # Restore the org: linked records restored too.
    resp = client.post(f"/api/recycle-bin/organizations/{org['id']}/restore")
    assert resp.status_code == 200

    assert _active_count(models.organizations) == 1
    assert _active_count(models.contacts) == 1
    assert _active_count(models.deals) == 1
    assert _active_count(models.activities) == 2


def test_restore_nonexistent(client):
    resp = client.post("/api/recycle-bin/organizations/999999/restore")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_purge_hard_removes(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.delete(f"/api/organizations/{org['id']}")

    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 200

    assert _count(models.organizations) == 0
    resp = client.get("/api/recycle-bin")
    assert len(resp.json()["organizations"]) == 0
