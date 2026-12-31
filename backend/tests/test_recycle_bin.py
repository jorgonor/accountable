"""Recycle bin tests: list soft-deleted, restore, purge."""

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


def test_recycle_bin_lists_soft_deleted(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.delete(f"/api/organizations/{org['id']}")

    resp = client.get("/api/recycle-bin")
    assert resp.status_code == 200
    assert len(resp.json()["organizations"]) == 1
    assert resp.json()["organizations"][0]["id"] == org["id"]
    # Activities do not appear in the recycle bin.
    assert "activities" not in resp.json()


def test_restore_organization_restores_linked_records(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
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
    client.post(
        "/api/activities",
        json={"contact_id": contact["id"], "type": "call", "description": "hi"},
    )
    client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "note", "description": "note"},
    )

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
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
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
    client.post(
        "/api/activities",
        json={"contact_id": contact["id"], "type": "call", "description": "hi"},
    )
    client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "note", "description": "note"},
    )

    # Delete the org (cascade soft-deletes everything), then purge it: the
    # whole family is hard-removed. Purge is a plain cascade.
    client.delete(f"/api/organizations/{org['id']}")
    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 200

    assert _count(models.organizations) == 0
    assert _count(models.contacts) == 0
    assert _count(models.deals) == 0
    assert _count(models.activities) == 0
    resp = client.get("/api/recycle-bin")
    assert resp.json() == {"organizations": [], "contacts": [], "deals": []}


def test_restore_contact_refused_when_org_soft_deleted(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()
    # Deleting the org cascade-soft-deletes the contact too.
    client.delete(f"/api/organizations/{org['id']}")

    # The contact cannot be restored while its organization is soft-deleted.
    resp = client.post(f"/api/recycle-bin/contacts/{contact['id']}/restore")
    assert resp.status_code == 409
    detail = resp.json()["detail"]
    assert "organization" in detail["error"].lower()
    assert "Restore the organization first" in detail["fix"]

    # Restore the organization first: the contact comes back with it.
    resp = client.post(f"/api/recycle-bin/organizations/{org['id']}/restore")
    assert resp.status_code == 200
    assert _active_count(models.contacts) == 1


def test_restore_deal_refused_when_org_soft_deleted(client):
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
    # Deleting the org cascade-soft-deletes the deal too.
    client.delete(f"/api/organizations/{org['id']}")

    # The deal cannot be restored while its organization is soft-deleted.
    resp = client.post(f"/api/recycle-bin/deals/{deal['id']}/restore")
    assert resp.status_code == 409
    detail = resp.json()["detail"]
    assert "organization" in detail["error"].lower()

    # Restore the organization first: the deal comes back with it.
    resp = client.post(f"/api/recycle-bin/organizations/{org['id']}/restore")
    assert resp.status_code == 200
    assert _active_count(models.deals) == 1


def test_contact_delete_blocked_by_active_deal(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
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

    # Deleting the contact is refused while an active deal lists it as main
    # contact.
    resp = client.delete(f"/api/contacts/{contact['id']}")
    assert resp.status_code == 409
    detail = resp.json()["detail"]
    assert "deal" in detail["error"].lower()
    assert "deals" in detail["fix"].lower()

    # Delete the deal first (it goes to the bin), then the contact can be
    # deleted.
    client.delete(f"/api/deals/{deal['id']}")
    resp = client.delete(f"/api/contacts/{contact['id']}")
    assert resp.status_code == 200

    # Purge the contact: plain cascade. The contact is hard-removed; the deal
    # survives (soft-deleted) with its contact reference nulled.
    resp = client.delete(f"/api/recycle-bin/contacts/{contact['id']}/purge")
    assert resp.status_code == 200
    assert _count(models.contacts) == 0
    bin_after = client.get("/api/recycle-bin").json()
    assert len(bin_after["contacts"]) == 0
    assert len(bin_after["deals"]) == 1
    assert bin_after["deals"][0]["contact_id"] is None


def test_restore_contact_restores_its_activities(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()
    activity = client.post(
        "/api/activities",
        json={"contact_id": contact["id"], "type": "call", "description": "hi"},
    ).json()
    # Soft-delete the activity, then the contact.
    client.delete(f"/api/activities/{activity['id']}")
    client.delete(f"/api/contacts/{contact['id']}")
    assert _active_count(models.contacts) == 0
    assert _active_count(models.activities) == 0

    # Restoring the contact restores its activities with it.
    resp = client.post(f"/api/recycle-bin/contacts/{contact['id']}/restore")
    assert resp.status_code == 200
    assert _active_count(models.contacts) == 1
    assert _active_count(models.activities) == 1


def test_restore_deal_restores_its_activities(client):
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
    activity = client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "note", "description": "note"},
    ).json()
    # Soft-delete the activity, then the deal (deal delete also cascades to
    # its activities, but this one is already soft-deleted).
    client.delete(f"/api/activities/{activity['id']}")
    client.delete(f"/api/deals/{deal['id']}")
    assert _active_count(models.deals) == 0
    assert _active_count(models.activities) == 0

    # Restoring the deal restores its activities with it.
    resp = client.post(f"/api/recycle-bin/deals/{deal['id']}/restore")
    assert resp.status_code == 200
    assert _active_count(models.deals) == 1
    assert _active_count(models.activities) == 1


def test_restore_active_record_refused(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    resp = client.post(f"/api/recycle-bin/organizations/{org['id']}/restore")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_purge_active_record_refused(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    resp = client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_restore_activity_refused(client):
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
        json={"contact_id": contact["id"], "type": "call", "description": "hi"},
    ).json()
    client.delete(f"/api/activities/{activity['id']}")

    # Activities cannot be restored individually.
    resp = client.post(f"/api/recycle-bin/activities/{activity['id']}/restore")
    assert resp.status_code == 400
    assert "fix" in resp.json()["detail"]


def test_purge_activity_refused(client):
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
        json={"contact_id": contact["id"], "type": "call", "description": "hi"},
    ).json()
    client.delete(f"/api/activities/{activity['id']}")

    # Activities cannot be purged individually.
    resp = client.delete(f"/api/recycle-bin/activities/{activity['id']}/purge")
    assert resp.status_code == 400
    assert "fix" in resp.json()["detail"]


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
    client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "note", "description": "note"},
    )
    # Deleting a deal soft-deletes its activities too.
    client.delete(f"/api/deals/{deal['id']}")
    bin_before = client.get("/api/recycle-bin").json()
    assert len(bin_before["deals"]) == 1

    resp = client.delete(f"/api/recycle-bin/deals/{deal['id']}/purge")
    assert resp.status_code == 200

    assert _count(models.deals) == 0
    # The deal's activities were hard-removed with it (they no longer exist).
    bin_after = client.get("/api/recycle-bin").json()
    assert len(bin_after["deals"]) == 0


def test_restore_writes_add_and_purge_removes_audit_trail(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.delete(f"/api/organizations/{org['id']}")
    client.post(f"/api/recycle-bin/organizations/{org['id']}/restore")
    entries = client.get(
        f"/api/audit-log?entity_type=organization&entity_ref={org['id']}"
    ).json()["entries"]
    latest = entries[0]
    assert latest["action"] == "add"
    client.delete(f"/api/organizations/{org['id']}")
    client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge")
    entries = client.get(
        f"/api/audit-log?entity_type=organization&entity_ref={org['id']}"
    ).json()["entries"]
    assert entries == []
