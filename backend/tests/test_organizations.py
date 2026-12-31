"""Organizations API tests: CRUD, soft-delete, cascade, affected records."""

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


def test_create_and_list_organization(client):
    resp = client.post(
        "/api/organizations",
        json={
            "name": "Acme Corp",
            "website": "https://acme.example",
            "industry": "Technology",
            "notes": "x",
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["name"] == "Acme Corp"
    assert body["deleted_at"] is None

    resp = client.get("/api/organizations")
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_get_organization_not_found_includes_fix(client):
    resp = client.get("/api/organizations/999999")
    assert resp.status_code == 404
    body = resp.json()["detail"]
    assert "error" in body and "fix" in body


def test_update_organization(client):
    resp = client.post("/api/organizations", json={"name": "Acme"})
    oid = resp.json()["id"]
    resp = client.patch(f"/api/organizations/{oid}", json={"industry": "Tech"})
    assert resp.status_code == 200
    assert resp.json()["industry"] == "Tech"


def test_delete_organization_soft(client):
    resp = client.post("/api/organizations", json={"name": "Acme"})
    oid = resp.json()["id"]

    resp = client.delete(f"/api/organizations/{oid}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["organization"]["deleted_at"] is not None

    # Hidden from normal list.
    assert _active_count(models.organizations) == 0
    # Present in recycle bin.
    resp = client.get("/api/recycle-bin")
    assert len(resp.json()["organizations"]) == 1


def test_delete_organization_cascades_and_returns_affected(client):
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
            "name": "Deal",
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

    resp = client.delete(f"/api/organizations/{org['id']}")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["contacts"]) == 1
    assert len(body["deals"]) == 1
    assert len(body["activities"]) == 2

    # Rows still exist (soft-deleted), none hard-deleted.
    assert _count(models.contacts) == 1
    assert _count(models.deals) == 1
    assert _count(models.activities) == 2
    # All linked records are hidden from normal queries.
    assert _active_count(models.contacts) == 0
    assert _active_count(models.deals) == 0
    assert _active_count(models.activities) == 0
    assert _active_count(models.organizations) == 0


def test_delete_nonexistent_organization(client):
    resp = client.delete("/api/organizations/999999")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_delete_already_soft_deleted_organization(client):
    resp = client.post("/api/organizations", json={"name": "Acme"})
    oid = resp.json()["id"]

    client.delete(f"/api/organizations/{oid}")
    # Already soft-deleted: deleting again is a 404, not a silent overwrite of
    # deleted_at.
    resp = client.delete(f"/api/organizations/{oid}")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_business_address_and_bank_persisted_masked_everywhere(client):
    full_bank = "IBAN DE00 1234 5678 9999"
    org = client.post(
        "/api/organizations",
        json={
            "name": "Acme",
            "business_address": "1 Main St",
            "bank_details": full_bank,
        },
    ).json()
    assert org["business_address"] == "1 Main St"
    assert org["bank_details"] == "•••• 9999"
    assert org["currencies"] == ["USD"]
    # List, detail and search payloads never carry the full bank value.
    assert full_bank not in client.get("/api/organizations").text
    assert full_bank not in client.get(f"/api/organizations/{org['id']}").text
    assert full_bank not in client.get("/api/search?q=Acme").text
    assert "•••• 9999" in client.get(f"/api/organizations/{org['id']}").text
    # Reveal returns full value to an authenticated user.
    reveal = client.get(
        f"/api/organizations/{org['id']}/bank-details",
        headers={"Authorization": "Bearer alice@example.com"},
    )
    assert reveal.status_code == 200
    assert reveal.json()["bank_details"] == full_bank


def test_reveal_refuses_unauthenticated(client, monkeypatch):
    org = client.post(
        "/api/organizations", json={"name": "Acme", "bank_details": "secret9999"}
    ).json()
    monkeypatch.setattr("backend.auth.is_testing", lambda: False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    resp = client.get(f"/api/organizations/{org['id']}/bank-details")
    assert resp.status_code == 401


def test_usd_removable_once_another_currency_remains_and_at_least_one(client):
    org = client.post(
        "/api/organizations", json={"name": "Acme", "currencies": ["USD", "EUR"]}
    ).json()
    assert org["currencies"] == ["USD", "EUR"]
    resp = client.patch(f"/api/organizations/{org['id']}", json={"currencies": ["EUR"]})
    assert resp.status_code == 200
    assert resp.json()["currencies"] == ["EUR"]
    resp = client.patch(f"/api/organizations/{org['id']}", json={"currencies": []})
    assert resp.status_code == 409
    assert "fix" in resp.json()["detail"]


def test_unlink_blocked_by_soft_deleted_deal_allowed_after_purge(client):
    client.put("/api/exchange-rates/EUR", json={"rate": 0.92})
    org = client.post(
        "/api/organizations", json={"name": "Acme", "currencies": ["USD", "EUR"]}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "Euro deal",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
            "currency": "EUR",
        },
    ).json()
    client.delete(f"/api/deals/{deal['id']}")
    resp = client.patch(f"/api/organizations/{org['id']}", json={"currencies": ["USD"]})
    assert resp.status_code == 409
    assert "EUR" in resp.json()["detail"]["error"]
    assert "fix" in resp.json()["detail"]
    assert (
        client.delete(f"/api/recycle-bin/deals/{deal['id']}/purge").status_code == 200
    )
    resp = client.patch(f"/api/organizations/{org['id']}", json={"currencies": ["USD"]})
    assert resp.status_code == 200
    assert resp.json()["currencies"] == ["USD"]
