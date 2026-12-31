"""Audit log: per-field entries, masking, lifecycle, read-only, history paging."""


def _entries(client, entity_type, ref):
    return client.get(
        f"/api/audit-log?entity_type={entity_type}&entity_ref={ref}"
    ).json()["entries"]


def _all_entries(client):
    return client.get("/api/audit-log?per_page=100").json()["entries"]


def test_create_skips_empty_fields_and_names_entity_field(client):
    org = client.post(
        "/api/organizations",
        json={
            "name": "Acme",
            "website": "https://x.example",
            "bank_details": "IBAN123456789999",
        },
    ).json()
    entries = _entries(client, "organization", org["id"])
    by_field = {e["field"]: e for e in entries}
    assert by_field["name"]["action"] == "add"
    assert by_field["name"]["new_value"] == "Acme"
    assert by_field["name"]["actor_email"]
    assert by_field["currencies"]["new_value"] == "USD"
    assert "notes" not in by_field  # empty/omitted skipped
    assert "industry" not in by_field
    # Bank masked in audit payload.
    assert by_field["bank_details"]["new_value"] == "•••• 9999"


def test_edit_per_changed_field_previous_arrow_new_stored(client):
    org = client.post(
        "/api/organizations", json={"name": "Acme", "business_address": "1 Main St"}
    ).json()
    client.patch(
        f"/api/organizations/{org['id']}", json={"name": "Acme2", "industry": "Tech"}
    )
    entries = _entries(client, "organization", org["id"])
    edits = {e["field"]: e for e in entries if e["action"] == "edit"}
    assert edits["name"]["previous_value"] == "Acme"
    assert edits["name"]["new_value"] == "Acme2"
    assert edits["industry"]["previous_value"] is None
    assert edits["industry"]["new_value"] == "Tech"
    # Business address in full when edited.
    client.patch(
        f"/api/organizations/{org['id']}",
        json={"business_address": "22 High Street, Town"},
    )
    entries = _entries(client, "organization", org["id"])
    addr = [e for e in entries if e["field"] == "business_address"][0]
    assert addr["new_value"] == "22 High Street, Town"


def test_contact_create_edit_delete_entries(client):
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
    entries = _entries(client, "contact", contact["id"])
    actions = {(e["field"], e["action"]) for e in entries}
    assert ("name", "add") in actions
    assert ("status", "edit") in actions
    assert ("name", "remove") in actions
    remove = [e for e in entries if e["action"] == "remove"][0]
    assert remove["new_value"] is None and remove["previous_value"]


def test_deal_stage_change_audits_stage_and_probability(client):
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
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"})
    entries = _entries(client, "deal", deal["id"])
    edits = {e["field"]: e for e in entries if e["action"] == "edit"}
    assert edits["stage"]["previous_value"] == "new"
    assert edits["stage"]["new_value"] == "proposal"
    assert edits["probability"]["previous_value"] == "10"
    assert edits["probability"]["new_value"] == "50"


def test_retained_across_soft_delete_and_restore(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    before = len(_entries(client, "organization", org["id"]))
    client.delete(f"/api/organizations/{org['id']}")
    entries = _entries(client, "organization", org["id"])
    assert len(entries) > before
    assert any(e["action"] == "remove" for e in entries)
    client.post(f"/api/recycle-bin/organizations/{org['id']}/restore")
    entries = _entries(client, "organization", org["id"])
    assert (
        any(e["action"] == "add" for e in entries[len(entries) - before - 1 :])
        or len(entries) > before + 1
    )


def test_purge_cascade_deletes_org_contact_deal_entries(client):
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
            "value_cents": 100,
            "probability": 1,
        },
    ).json()
    client.delete(f"/api/organizations/{org['id']}")
    assert _entries(client, "organization", org["id"])
    assert _entries(client, "contact", contact["id"])
    assert _entries(client, "deal", deal["id"])
    assert (
        client.delete(f"/api/recycle-bin/organizations/{org['id']}/purge").status_code
        == 200
    )
    assert _entries(client, "organization", org["id"]) == []
    assert _entries(client, "contact", contact["id"]) == []
    assert _entries(client, "deal", deal["id"]) == []


def test_no_mutation_endpoints(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    entry = _entries(client, "organization", org["id"])[0]
    assert client.post("/api/audit-log", json={}).status_code == 405
    assert client.patch(f"/api/audit-log/{entry['id']}", json={}).status_code == 405
    assert client.put(f"/api/audit-log/{entry['id']}", json={}).status_code == 405
    assert client.delete(f"/api/audit-log/{entry['id']}").status_code == 405


def test_bank_reveal_and_nonbank_refusal(client):
    org = client.post(
        "/api/organizations",
        json={"name": "Acme", "bank_details": "IBAN DE00 1234 5678 9999"},
    ).json()
    entries = _entries(client, "organization", org["id"])
    bank = [e for e in entries if e["field"] == "bank_details"][0]
    assert "IBAN" not in str(bank)
    resp = client.get(f"/api/audit-log/{bank['id']}/bank-details")
    assert resp.status_code == 200
    assert resp.json()["new_value"] == "IBAN DE00 1234 5678 9999"
    name_entry = [e for e in entries if e["field"] == "name"][0]
    refused = client.get(f"/api/audit-log/{name_entry['id']}/bank-details")
    assert refused.status_code == 400
    assert "fix" in refused.json()["detail"]


def test_exchange_rate_history_paginated_newest_first(client):
    client.put("/api/exchange-rates/EUR", json={"rate": 0.9})
    client.put("/api/exchange-rates/CHF", json={"rate": 0.8})
    client.put("/api/exchange-rates/EUR", json={"rate": 0.91})
    resp = client.get(
        "/api/audit-log?entity_type=exchange_rate&page=1&per_page=2"
    ).json()
    assert resp["total"] == 3
    assert len(resp["entries"]) == 2
    assert resp["entries"][0]["new_value"] == "0.91"
    page2 = client.get(
        "/api/audit-log?entity_type=exchange_rate&page=2&per_page=2"
    ).json()
    assert len(page2["entries"]) == 1


def test_refused_request_writes_no_audit(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    before = len(_all_entries(client))
    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "D",
            "stage": "new",
            "value_cents": 1,
            "probability": 1,
            "currency": "EUR",
        },
    )
    assert resp.status_code == 422
    assert len(_all_entries(client)) == before
