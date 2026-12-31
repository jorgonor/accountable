"""Contacts API tests: CRUD, status filter, soft-delete."""

from backend.database import engine
from backend import models


def test_create_contact_requires_name_and_organization(client):
    resp = client.post("/api/contacts", json={"name": "Dana"})
    assert resp.status_code == 400
    assert "fix" in resp.json()["detail"]

    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    resp = client.post(
        "/api/contacts",
        json={
            "organization_id": org["id"],
            "name": "Dana Reed",
            "email": "dana@acme.example",
            "status": "customer",
        },
    )
    assert resp.status_code == 201
    assert resp.json()["status"] == "customer"


def test_list_contacts_status_filter(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Lead", "status": "lead"},
    )
    client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Customer", "status": "customer"},
    )

    resp = client.get("/api/contacts?status=lead")
    assert resp.status_code == 200
    assert all(c["status"] == "lead" for c in resp.json())
    assert len(resp.json()) == 1

    resp = client.get("/api/contacts")
    assert len(resp.json()) == 2


def test_update_and_soft_delete_contact(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()

    resp = client.patch(f"/api/contacts/{contact['id']}", json={"status": "customer"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "customer"

    resp = client.delete(f"/api/contacts/{contact['id']}")
    assert resp.status_code == 200
    assert resp.json()["contact"]["deleted_at"] is not None

    assert _active_count(models.contacts) == 0
    resp = client.get("/api/recycle-bin")
    assert len(resp.json()["contacts"]) == 1


def test_delete_already_soft_deleted_contact(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={"organization_id": org["id"], "name": "Dana", "status": "lead"},
    ).json()

    client.delete(f"/api/contacts/{contact['id']}")
    # Already soft-deleted: deleting again is a 404, not a silent overwrite of
    # deleted_at.
    resp = client.delete(f"/api/contacts/{contact['id']}")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_contact_audit_entries_per_field(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts",
        json={
            "organization_id": org["id"],
            "name": "Dana",
            "status": "lead",
            "email": "d@x.example",
        },
    ).json()
    client.patch(f"/api/contacts/{contact['id']}", json={"status": "qualified"})
    client.delete(f"/api/contacts/{contact['id']}")
    entries = client.get(
        f"/api/audit-log?entity_type=contact&entity_ref={contact['id']}"
    ).json()["entries"]
    by = {(e["field"], e["action"]) for e in entries}
    assert ("name", "add") in by
    assert ("status", "edit") in by
    assert ("status", "remove") in by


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
