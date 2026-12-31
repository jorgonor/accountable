"""Pipeline tests: grouping by stage with position, position reindexing."""


def _positions_by_stage(client, stage):
    resp = client.get("/api/pipeline")
    assert resp.status_code == 200
    for column in resp.json()["columns"]:
        if column["stage"] == stage:
            return [d["position"] for d in column["deals"]]
    return []


def test_pipeline_has_all_six_stages(client):
    resp = client.get("/api/pipeline")
    assert resp.status_code == 200
    stages = [c["stage"] for c in resp.json()["columns"]]
    assert stages == ["new", "qualified", "proposal", "negotiation", "won", "lost"]


def test_deals_grouped_by_stage_ordered_by_position(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "A",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
            "position": 3,
        },
    )
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "B",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
            "position": 1,
        },
    )
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "C",
            "stage": "qualified",
            "value_cents": 1000,
            "probability": 25,
            "position": 1,
        },
    )

    resp = client.get("/api/pipeline")
    new_deals = [d["name"] for d in resp.json()["columns"][0]["deals"]]
    assert new_deals == ["B", "A"]
    qualified_deals = [d["name"] for d in resp.json()["columns"][1]["deals"]]
    assert qualified_deals == ["C"]


def test_position_reindexing_persists(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    deal_a = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "A",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
            "position": 1,
        },
    ).json()
    deal_b = client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "B",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
            "position": 2,
        },
    ).json()

    # Reindex: A moves to position 2, B to position 1.
    client.patch(f"/api/deals/{deal_a['id']}", json={"position": 2})
    client.patch(f"/api/deals/{deal_b['id']}", json={"position": 1})

    assert _positions_by_stage(client, "new") == [1, 2]
    names = [
        d["name"] for d in client.get("/api/pipeline").json()["columns"][0]["deals"]
    ]
    assert names == ["B", "A"]


def _new_org(client):
    return client.post("/api/organizations", json={"name": "Acme"}).json()


def _new_deal(client, org_id, name, stage="new", **extra):
    payload = {
        "organization_id": org_id,
        "name": name,
        "stage": stage,
        "value_cents": 1000,
        "probability": 10,
    }
    payload.update(extra)
    return client.post("/api/deals", json=payload).json()


def _deals_in_column(client, stage):
    for column in client.get("/api/pipeline").json()["columns"]:
        if column["stage"] == stage:
            return [d["name"] for d in column["deals"]]
    return []


def test_within_column_reorder_persists_across_refresh(client):
    """A card dropped higher in its own column keeps its place after a refresh.

    Only the dragged deal's position is PATCHed by the board; the backend
    reindexes the whole column, so no two deals share a position value and
    GET /api/pipeline cannot fall back to created_at order.
    """
    org = _new_org(client)
    ids = [_new_deal(client, org["id"], name)["id"] for name in ("A", "B", "C")]

    # Drag C onto A: the board PATCHes C's position to 1 (top of the column).
    resp = client.patch(f"/api/deals/{ids[2]}", json={"position": 1})
    assert resp.status_code == 200
    assert resp.json()["position"] == 1

    # Positions are a dense 1..N and the new order survives a refresh.
    assert _positions_by_stage(client, "new") == [1, 2, 3]
    assert _deals_in_column(client, "new") == ["C", "A", "B"]


def test_cross_stage_move_reindexes_source_and_target_columns(client):
    org = _new_org(client)
    deal_a = _new_deal(client, org["id"], "A", stage="new")
    _new_deal(client, org["id"], "B", stage="new")
    _new_deal(client, org["id"], "X", stage="qualified")

    resp = client.patch(
        f"/api/deals/{deal_a['id']}", json={"stage": "qualified", "position": 1}
    )
    assert resp.status_code == 200

    # The source column closes the gap the moved deal left; the target column
    # is a dense 1..N with the moved deal at the dropped slot.
    assert _positions_by_stage(client, "new") == [1]
    assert _positions_by_stage(client, "qualified") == [1, 2]
    assert _deals_in_column(client, "qualified") == ["A", "X"]


def test_stage_change_without_position_appends_to_end_of_target_column(client):
    org = _new_org(client)
    deal_a = _new_deal(client, org["id"], "A", stage="new")
    _new_deal(client, org["id"], "X", stage="qualified")
    _new_deal(client, org["id"], "Y", stage="qualified")

    resp = client.patch(f"/api/deals/{deal_a['id']}", json={"stage": "qualified"})
    assert resp.status_code == 200

    assert _positions_by_stage(client, "qualified") == [1, 2, 3]
    assert _deals_in_column(client, "qualified") == ["X", "Y", "A"]


def test_invalid_position_is_rejected(client):
    org = _new_org(client)
    deal = _new_deal(client, org["id"], "A")

    resp = client.patch(f"/api/deals/{deal['id']}", json={"position": "first"})
    assert resp.status_code == 400
    assert resp.json()["detail"]["error"]

    resp = client.patch(f"/api/deals/{deal['id']}", json={"position": 1.5})
    assert resp.status_code == 400


def test_new_deal_appends_to_end_of_its_column(client):
    """A created deal joins the end of its stage column (dense 1..N)."""
    org = _new_org(client)
    first = _new_deal(client, org["id"], "First")
    second = _new_deal(client, org["id"], "Second")
    assert (first["position"], second["position"]) == (1, 2)
    assert _deals_in_column(client, "new") == ["First", "Second"]

    # An explicit position is still honoured as provided.
    third = _new_deal(client, org["id"], "Third", position=5)
    assert third["position"] == 5


def test_pipeline_display_currency_conversion_keeps_deal_original(client):
    client.put("/api/exchange-rates/EUR", json={"rate": 2})
    org = client.post(
        "/api/organizations", json={"name": "Acme", "currencies": ["USD", "EUR"]}
    ).json()
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "Euro",
            "stage": "new",
            "value_cents": 1000,
            "probability": 10,
            "currency": "EUR",
        },
    )
    resp = client.get("/api/pipeline?currency=USD")
    assert resp.status_code == 200
    body = resp.json()
    assert body["currency"] == "USD"
    new_col = [c for c in body["columns"] if c["stage"] == "new"][0]
    assert new_col["total_value_cents"] == 500
    assert new_col["deals"][0]["currency"] == "EUR"
    assert new_col["deals"][0]["value_cents"] == 1000
    assert client.get("/api/pipeline?currency=GBP").status_code == 422


def test_restored_deal_rejoins_end_of_its_column(client):
    org = _new_org(client)
    _new_deal(client, org["id"], "A")
    deal_b = _new_deal(client, org["id"], "B")

    # Soft-delete B, then add C to the same column while B is in the bin.
    assert client.delete(f"/api/deals/{deal_b['id']}").status_code == 200
    deal_c = _new_deal(client, org["id"], "C")
    assert deal_c["position"] == 2

    # Restoring B puts it back at the end of the column, positions stay 1..N.
    assert (
        client.post(f"/api/recycle-bin/deals/{deal_b['id']}/restore").status_code == 200
    )
    assert _positions_by_stage(client, "new") == [1, 2, 3]
    assert _deals_in_column(client, "new") == ["A", "C", "B"]
