"""Deals API tests: CRUD, probability handling, stage-change activity note."""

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


def test_create_deal_value_cents_is_integer(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 12345,
            "probability": 10,
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert isinstance(body["value_cents"], int)
    assert not isinstance(body["value_cents"], float)
    assert body["value_cents"] == 12345

    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "E",
            "stage": "new",
            "value_cents": 12.5,
            "probability": 10,
        },
    )
    assert resp.status_code == 400
    assert "fix" in resp.json()["detail"]


def test_stage_change_stores_probability_as_provided_and_writes_activity(client):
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

    # Drag to proposal with a manually provided probability.
    resp = client.patch(
        f"/api/deals/{deal['id']}",
        json={"stage": "proposal", "probability": 55},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["stage"] == "proposal"
    assert body["probability"] == 55  # stored as provided

    # A "Moved from X to Y" activity note attached to the deal.
    resp = client.get(f"/api/activities?deal_id={deal['id']}")
    assert resp.status_code == 200
    descriptions = [a["description"] for a in resp.json()]
    assert any(d == "Moved from new to proposal" for d in descriptions)


def test_probability_kept_until_next_stage_change(client):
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

    # Change a non-stage field: probability must be kept.
    resp = client.patch(f"/api/deals/{deal['id']}", json={"name": "D renamed"})
    assert resp.status_code == 200
    assert resp.json()["probability"] == 10

    # Change stage again: new probability provided is stored.
    resp = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "won", "probability": 100}
    )
    assert resp.status_code == 200
    assert resp.json()["probability"] == 100


def test_soft_delete_deal(client):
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

    resp = client.delete(f"/api/deals/{deal['id']}")
    assert resp.status_code == 200
    assert resp.json()["deal"]["deleted_at"] is not None
    assert _active_count(models.deals) == 0


def test_delete_already_soft_deleted_deal(client):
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

    client.delete(f"/api/deals/{deal['id']}")
    # Already soft-deleted: deleting again is a 404, not a silent overwrite of
    # deleted_at.
    resp = client.delete(f"/api/deals/{deal['id']}")
    assert resp.status_code == 404
    assert "fix" in resp.json()["detail"]


def test_deal_currency_defaults_usd_and_refused_without_allowance_or_rate(client):
    org = client.post(
        "/api/organizations", json={"name": "Acme", "currencies": ["USD"]}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 100,
            "probability": 1,
        },
    ).json()
    assert deal["currency"] == "USD"
    # EUR not allowed for org.
    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "E",
            "stage": "new",
            "value_cents": 100,
            "probability": 1,
            "currency": "EUR",
        },
    )
    assert resp.status_code == 422
    assert "fix" in resp.json()["detail"]
    # EUR allowed but no rate yet.
    org2 = client.post(
        "/api/organizations", json={"name": "B", "currencies": ["USD", "EUR"]}
    ).json()
    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org2["id"],
            "name": "E",
            "stage": "new",
            "value_cents": 100,
            "probability": 1,
            "currency": "EUR",
        },
    )
    assert resp.status_code == 422
    assert "rate" in resp.json()["detail"]["fix"].lower()
    # With a rate it succeeds; patching currency to a not-allowed one is refused.
    client.put("/api/exchange-rates/EUR", json={"rate": 0.92})
    ok = client.post(
        "/api/deals",
        json={
            "organization_id": org2["id"],
            "name": "E",
            "stage": "new",
            "value_cents": 100,
            "probability": 1,
            "currency": "EUR",
        },
    )
    assert ok.status_code == 201
    assert ok.json()["currency"] == "EUR"
    resp = client.patch(f"/api/deals/{deal['id']}", json={"currency": "EUR"})
    assert resp.status_code == 422
