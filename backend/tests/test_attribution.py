"""User attribution tests: created_by_id / updated_by_id on every record type.

Records created through the API are attributed to the authenticated user;
updates record who last changed it; soft-delete cascades and restores are
attributed too.
"""

from backend.database import engine
from backend import models


def _user_id(email: str) -> int:
    with engine.connect() as conn:
        row = (
            conn.execute(models.users.select().where(models.users.c.email == email))
            .mappings()
            .first()
        )
        assert row is not None, f"no user {email!r}"
        return row["id"]


def _touch(client, auth, email: str) -> int:
    """Make any authenticated request as the user (materialises the row)."""
    client.get("/api/organizations", headers=auth(email))
    return _user_id(email)


def _org(client, auth, name="Acme"):
    resp = client.post(
        "/api/organizations", json={"name": name}, headers=auth("a@x.com")
    )
    assert resp.status_code == 201
    return resp.json()


def _contact(client, auth, org_id, name="Dana"):
    resp = client.post(
        "/api/contacts",
        json={"organization_id": org_id, "name": name, "status": "lead"},
        headers=auth("a@x.com"),
    )
    assert resp.status_code == 201
    return resp.json()


def _deal(client, auth, org_id, contact_id=None, name="Deal"):
    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org_id,
            "contact_id": contact_id,
            "name": name,
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
        },
        headers=auth("a@x.com"),
    )
    assert resp.status_code == 201
    return resp.json()


def _activity(client, auth, **relation):
    resp = client.post(
        "/api/activities",
        json={"type": "note", "description": "hi", **relation},
        headers=auth("a@x.com"),
    )
    assert resp.status_code == 201
    return resp.json()


def test_create_records_are_attributed(client, auth):
    resp = client.post(
        "/api/organizations", json={"name": "Acme"}, headers=auth("alice@x.com")
    )
    assert resp.status_code == 201
    org = resp.json()
    alice_id = _user_id("alice@x.com")
    assert org["created_by_id"] == alice_id
    assert org["updated_by_id"] == alice_id


def test_every_record_type_tracks_attribution(client, auth):
    org = _org(client, auth)
    contact = _contact(client, auth, org["id"])
    deal = _deal(client, auth, org["id"], contact["id"])
    activity = _activity(client, auth, contact_id=contact["id"])

    alice_id = _user_id("a@x.com")
    for record in (org, contact, deal, activity):
        assert record["created_by_id"] == alice_id
        assert record["updated_by_id"] == alice_id


def test_update_records_updated_by_not_created_by(client, auth):
    org = _org(client, auth)
    contact = _contact(client, auth, org["id"])
    deal = _deal(client, auth, org["id"], contact["id"])
    activity = _activity(client, auth, contact_id=contact["id"])

    alice_id = _user_id("a@x.com")
    bob_id = _touch(client, auth, "bob@x.com")
    assert bob_id != alice_id
    bob = auth("bob@x.com")

    resp = client.patch(
        f"/api/organizations/{org['id']}", json={"industry": "Tech"}, headers=bob
    )
    assert resp.status_code == 200
    assert resp.json()["created_by_id"] == alice_id
    assert resp.json()["updated_by_id"] == bob_id

    resp = client.patch(
        f"/api/contacts/{contact['id']}", json={"status": "qualified"}, headers=bob
    )
    assert resp.json()["created_by_id"] == alice_id
    assert resp.json()["updated_by_id"] == bob_id

    resp = client.patch(
        f"/api/deals/{deal['id']}", json={"value_cents": 2000}, headers=bob
    )
    assert resp.json()["created_by_id"] == alice_id
    assert resp.json()["updated_by_id"] == bob_id

    resp = client.patch(
        f"/api/activities/{activity['id']}", json={"done": True}, headers=bob
    )
    assert resp.json()["created_by_id"] == alice_id
    assert resp.json()["updated_by_id"] == bob_id


def test_stage_change_activity_is_attributed(client, auth):
    org = _org(client, auth)
    deal = _deal(client, auth, org["id"])

    bob_id = _touch(client, auth, "bob@x.com")

    resp = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "won"}, headers=auth("bob@x.com")
    )
    assert resp.status_code == 200

    activities = client.get(f"/api/activities?deal_id={deal['id']}").json()
    moved = [a for a in activities if a["description"].startswith("Moved from")]
    assert len(moved) == 1
    assert moved[0]["created_by_id"] == bob_id
    assert moved[0]["updated_by_id"] == bob_id


def test_soft_delete_cascade_records_updated_by(client, auth):
    org = _org(client, auth)
    contact = _contact(client, auth, org["id"])
    _deal(client, auth, org["id"], contact["id"])
    _activity(client, auth, contact_id=contact["id"])

    bob_id = _touch(client, auth, "bob@x.com")

    resp = client.delete(f"/api/organizations/{org['id']}", headers=auth("bob@x.com"))
    assert resp.status_code == 200
    body = resp.json()
    # The organization is refreshed after the soft-delete; the linked records in
    # the response are the pre-delete snapshot (for the confirmation dialog).
    assert body["organization"]["updated_by_id"] == bob_id
    assert len(body["contacts"]) == 1
    assert len(body["deals"]) == 1
    assert len(body["activities"]) == 1

    # Every cascaded row records who last changed it.
    with engine.connect() as conn:
        for table in (models.contacts, models.deals, models.activities):
            rows = conn.execute(table.select()).mappings().all()
            assert len(rows) == 1
            assert rows[0]["updated_by_id"] == bob_id


def test_emails_are_exposed_and_track_updates(client, auth):
    org = _org(client, auth)
    contact = _contact(client, auth, org["id"])
    deal = _deal(client, auth, org["id"], contact["id"])
    activity = _activity(client, auth, contact_id=contact["id"])

    for record in (org, contact, deal, activity):
        assert record["created_by_email"] == "a@x.com"
        assert record["updated_by_email"] == "a@x.com"

    # List and get-one responses carry the emails too.
    listed = client.get("/api/organizations").json()
    assert [o for o in listed if o["id"] == org["id"]][0][
        "created_by_email"
    ] == "a@x.com"
    fetched = client.get(f"/api/deals/{deal['id']}").json()
    assert fetched["created_by_email"] == "a@x.com"
    assert fetched["updated_by_email"] == "a@x.com"

    # An update by a second user changes only the updater email.
    bob = auth("bob@x.com")
    _touch(client, auth, "bob@x.com")
    resp = client.patch(
        f"/api/organizations/{org['id']}", json={"industry": "Tech"}, headers=bob
    )
    assert resp.json()["created_by_email"] == "a@x.com"
    assert resp.json()["updated_by_email"] == "bob@x.com"

    resp = client.patch(
        f"/api/activities/{activity['id']}", json={"done": True}, headers=bob
    )
    assert resp.json()["created_by_email"] == "a@x.com"
    assert resp.json()["updated_by_email"] == "bob@x.com"

    fetched = client.get(f"/api/contacts/{contact['id']}").json()
    assert fetched["created_by_email"] == "a@x.com"
    assert fetched["updated_by_email"] == "a@x.com"


def test_dashboard_activity_rows_carry_attribution_emails(client, auth):
    org = _org(client, auth)
    contact = _contact(client, auth, org["id"])
    activity = _activity(client, auth, contact_id=contact["id"])

    resp = client.post(
        "/api/activities",
        json={
            "contact_id": contact["id"],
            "type": "call",
            "description": "follow up soon",
            "follow_up_date": "2999-01-01",
        },
        headers=auth("a@x.com"),
    )
    assert resp.status_code == 201
    follow_up = resp.json()
    assert follow_up["created_by_email"] == "a@x.com"

    # Bob edits both activities: dashboard rows show creator + updater emails.
    bob = auth("bob@x.com")
    _touch(client, auth, "bob@x.com")
    client.patch(f"/api/activities/{activity['id']}", json={"done": True}, headers=bob)
    client.patch(
        f"/api/activities/{follow_up['id']}",
        json={"description": "follow up soon (edited)"},
        headers=bob,
    )

    dashboard = client.get("/api/dashboard").json()
    recent = [a for a in dashboard["recent_activities"] if a["id"] == activity["id"]]
    assert recent[0]["created_by_email"] == "a@x.com"
    assert recent[0]["updated_by_email"] == "bob@x.com"

    upcoming = [
        a for a in dashboard["upcoming_follow_ups"] if a["id"] == follow_up["id"]
    ]
    assert upcoming[0]["created_by_email"] == "a@x.com"
    assert upcoming[0]["updated_by_email"] == "bob@x.com"
    assert dashboard["overdue_follow_ups"] == [] or all(
        "created_by_email" in a for a in dashboard["overdue_follow_ups"]
    )


def test_restore_records_updated_by(client, auth):
    org = _org(client, auth)
    client.delete(f"/api/organizations/{org['id']}", headers=auth("a@x.com"))

    bob_id = _touch(client, auth, "bob@x.com")

    resp = client.post(
        f"/api/recycle-bin/organizations/{org['id']}/restore", headers=auth("bob@x.com")
    )
    assert resp.status_code == 200
    restored = client.get(f"/api/organizations/{org['id']}").json()
    assert restored["updated_by_id"] == bob_id
