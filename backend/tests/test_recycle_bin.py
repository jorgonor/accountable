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


def test_purge_organization_cascades_to_linked_records(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"organization_id": org["id"], "name": "Dana", "status": "lead"}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "contact_id": contact["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
        },
    ).json()
    client.post("/api/activities", json={"contact_id": contact["id"], "type": "call", "description": "hi"})
    client.post("/api/activities", json={"deal_id": deal["id"], "type": "note", "description": "note"})

    # Delete the org (cascade soft-deletes everything), then purge it: the
    # whole family is hard-removed.
    client.delete(f"/api/organizations/{org['id']}")
    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 200

    assert _count(models.organizations) == 0
    assert _count(models.contacts) == 0
    assert _count(models.deals) == 0
    assert _count(models.activities) == 0
    resp = client.get("/api/recycle-bin")
    assert resp.json() == {
        "organizations": [],
        "contacts": [],
        "deals": [],
        "activities": [],
    }


def test_purge_organization_blocked_by_active_contacts(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"organization_id": org["id"], "name": "Dana", "status": "lead"}
    ).json()
    client.delete(f"/api/organizations/{org['id']}")

    # Restore the contact on its own: the org is in the bin but the contact is
    # active, so the org purge must be refused, naming the entity and page.
    resp = client.post(f"/api/recycle-bin/contacts/{contact['id']}/restore")
    assert resp.status_code == 200

    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 409
    detail = resp.json()["detail"]
    assert "contact" in detail["error"].lower()
    assert "contacts page" in detail["fix"].lower()

    # Delete the contact (so it is in the bin too), then the purge works.
    client.delete(f"/api/contacts/{contact['id']}")
    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 200
    assert _count(models.organizations) == 0
    assert _count(models.contacts) == 0


def test_purge_organization_blocked_by_active_deals(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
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
    client.delete(f"/api/organizations/{org['id']}")

    # Restore the deal on its own: the org purge must be refused.
    resp = client.post(f"/api/recycle-bin/deals/{deal['id']}/restore")
    assert resp.status_code == 200

    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 409
    detail = resp.json()["detail"]
    assert "deal" in detail["error"].lower()
    assert "deals page" in detail["fix"].lower()

    client.delete(f"/api/deals/{deal['id']}")
    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 200
    assert _count(models.organizations) == 0
    assert _count(models.deals) == 0


def test_purge_contact_blocked_by_active_deals(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"organization_id": org["id"], "name": "Dana", "status": "lead"}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "contact_id": contact["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
        },
    ).json()
    # Deleting a contact does not cascade to its deals, so an active deal can
    # reference a soft-deleted contact: the purge must be refused.
    client.delete(f"/api/contacts/{contact['id']}")

    resp = client.delete(f"/api/recycle-bin/contacts/{contact['id']}/purge")
    assert resp.status_code == 409
    detail = resp.json()["detail"]
    assert "deal" in detail["error"].lower()
    assert "deals page" in detail["fix"].lower()

    # Delete the deal (so it is in the bin too), then the purge works and the
    # deal survives with its contact reference nulled.
    client.delete(f"/api/deals/{deal['id']}")
    resp = client.delete(f"/api/recycle-bin/contacts/{contact['id']}/purge")
    assert resp.status_code == 200
    assert _count(models.contacts) == 0
    bin_after = client.get("/api/recycle-bin").json()
    assert len(bin_after["contacts"]) == 0
    assert len(bin_after["deals"]) == 1
    assert bin_after["deals"][0]["contact_id"] is None


def test_purge_contact_nulls_references_and_hard_removes(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"organization_id": org["id"], "name": "Dana", "status": "lead"}
    ).json()
    client.post("/api/activities", json={"contact_id": contact["id"], "type": "call", "description": "hi"})
    client.delete(f"/api/contacts/{contact['id']}")

    resp = client.delete(f"/api/recycle-bin/contacts/{contact['id']}/purge")
    assert resp.status_code == 200

    # The contact is hard-removed; the activity survives with its reference nulled.
    assert _count(models.contacts) == 0
    resp = client.get(f"/api/contacts/{contact['id']}")
    assert resp.status_code == 404
    bin_after = client.get("/api/recycle-bin").json()
    assert len(bin_after["contacts"]) == 0
    # The activity is still active (deleting a contact does not delete its
    # activities), so it is not in the bin — but its reference is nulled.
    with engine.connect() as conn:
        activities = conn.execute(models.activities.select()).mappings().all()
    assert len(activities) == 1
    assert activities[0]["contact_id"] is None


def test_purge_deal_removes_its_activities(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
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
    client.post("/api/activities", json={"deal_id": deal["id"], "type": "note", "description": "note"})
    # Deleting a deal soft-deletes its activities too.
    client.delete(f"/api/deals/{deal['id']}")
    bin_before = client.get("/api/recycle-bin").json()
    assert len(bin_before["deals"]) == 1
    assert len(bin_before["activities"]) == 1

    resp = client.delete(f"/api/recycle-bin/deals/{deal['id']}/purge")
    assert resp.status_code == 200

    assert _count(models.deals) == 0
    # The deal's activities were hard-removed with it (they no longer exist).
    bin_after = client.get("/api/recycle-bin").json()
    assert len(bin_after["deals"]) == 0
    assert len(bin_after["activities"]) == 0


def test_purge_activity_hard_removes(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"organization_id": org["id"], "name": "Dana", "status": "lead"}
    ).json()
    activity = client.post(
        "/api/activities", json={"contact_id": contact["id"], "type": "call", "description": "hi"}
    ).json()
    client.delete(f"/api/activities/{activity['id']}")

    resp = client.delete(f"/api/recycle-bin/activities/{activity['id']}/purge")
    assert resp.status_code == 200
    assert _count(models.activities) == 0
    bin_after = client.get("/api/recycle-bin").json()
    assert len(bin_after["activities"]) == 0
