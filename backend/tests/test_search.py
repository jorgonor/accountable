"""Global search tests: /api/search and the list ``?search=`` parameters.

Search is case-insensitive substring matching (SQLAlchemy ``ilike``, the same
on SQLite and Postgres) across organization names, contact names or emails,
and deal names. LIKE wildcards in the query are escaped, and soft-deleted
records are never returned.
"""


def _org(client, name):
    resp = client.post("/api/organizations", json={"name": name})
    assert resp.status_code == 201
    return resp.json()


def _contact(client, org_id, name, email):
    resp = client.post(
        "/api/contacts",
        json={
            "organization_id": org_id,
            "name": name,
            "email": email,
            "status": "lead",
        },
    )
    assert resp.status_code == 201
    return resp.json()


def _deal(client, org_id, name):
    resp = client.post(
        "/api/deals",
        json={
            "organization_id": org_id,
            "name": name,
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_global_search_finds_organizations_case_insensitively(client):
    _org(client, "Acme Corp")
    _org(client, "Globex")

    resp = client.get("/api/search", params={"q": "acme"})
    assert resp.status_code == 200
    body = resp.json()
    assert [o["name"] for o in body["organizations"]] == ["Acme Corp"]
    assert body["contacts"] == []
    assert body["deals"] == []

    # Case-insensitive in both directions.
    resp = client.get("/api/search", params={"q": "ACME"})
    assert [o["name"] for o in resp.json()["organizations"]] == ["Acme Corp"]
    resp = client.get("/api/search", params={"q": "globex"})
    assert [o["name"] for o in resp.json()["organizations"]] == ["Globex"]


def test_global_search_finds_contacts_by_name_or_email(client):
    org = _org(client, "Acme Corp")
    _contact(client, org["id"], "Dana Reed", "dana@acme.example")
    _contact(client, org["id"], "Sam Lee", "sam@acme.example")

    resp = client.get("/api/search", params={"q": "dana"})
    assert [c["name"] for c in resp.json()["contacts"]] == ["Dana Reed"]

    resp = client.get("/api/search", params={"q": "DANA@"})
    assert [c["name"] for c in resp.json()["contacts"]] == ["Dana Reed"]


def test_global_search_finds_deals_by_name(client):
    org = _org(client, "Acme Corp")
    _deal(client, org["id"], "Acme ERP rollout")
    _deal(client, org["id"], "Globex line upgrade")

    resp = client.get("/api/search", params={"q": "erp"})
    assert [d["name"] for d in resp.json()["deals"]] == ["Acme ERP rollout"]

    resp = client.get("/api/search", params={"q": "ERP"})
    assert [d["name"] for d in resp.json()["deals"]] == ["Acme ERP rollout"]


def test_global_search_empty_query_returns_empty_lists(client):
    _org(client, "Acme Corp")
    assert client.get("/api/search", params={"q": ""}).json() == {
        "organizations": [],
        "contacts": [],
        "deals": [],
    }
    assert client.get("/api/search").json() == {
        "organizations": [],
        "contacts": [],
        "deals": [],
    }


def test_global_search_no_match_returns_empty_lists(client):
    _org(client, "Acme Corp")
    assert client.get("/api/search", params={"q": "zzz-no-match"}).json() == {
        "organizations": [],
        "contacts": [],
        "deals": [],
    }


def test_global_search_excludes_soft_deleted(client):
    org = _org(client, "Acme Corp")
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 200
    assert client.get("/api/search", params={"q": "acme"}).json()["organizations"] == []


def test_global_search_escapes_like_wildcards(client):
    _org(client, "Acme Corp")
    _org(client, "100% Real Co")
    # "%" and "_" are LIKE wildcards; escaped, they match only literally.
    resp = client.get("/api/search", params={"q": "%"})
    assert [o["name"] for o in resp.json()["organizations"]] == ["100% Real Co"]
    resp = client.get("/api/search", params={"q": "_"})
    assert [o["name"] for o in resp.json()["organizations"]] == []


def test_list_search_parameters(client):
    org = _org(client, "Acme Corp")
    _org(client, "Globex")
    _contact(client, org["id"], "Dana Reed", "dana@acme.example")
    _contact(client, org["id"], "Sam Lee", "sam@acme.example")
    deal = _deal(client, org["id"], "Acme ERP rollout")
    _deal(client, org["id"], "Globex line upgrade")
    client.post(
        "/api/activities",
        json={"deal_id": deal["id"], "type": "note", "description": "Proposal sent"},
    )

    # Organizations by name, case-insensitive.
    assert len(client.get("/api/organizations", params={"search": "acme"}).json()) == 1
    assert len(client.get("/api/organizations", params={"search": "ACME"}).json()) == 1
    # Contacts by name or email.
    assert len(client.get("/api/contacts", params={"search": "dana"}).json()) == 1
    assert len(client.get("/api/contacts", params={"search": "sam@acme"}).json()) == 1
    # Deals by name.
    assert len(client.get("/api/deals", params={"search": "erp"}).json()) == 1
    # Activities by description.
    assert len(client.get("/api/activities", params={"search": "proposal"}).json()) == 1
    # An empty search term means no filter.
    assert len(client.get("/api/organizations", params={"search": ""}).json()) == 2
