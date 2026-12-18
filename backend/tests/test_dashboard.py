"""Dashboard aggregate tests: won revenue, open pipeline, funnel."""


def _open_pipeline(client):
    resp = client.get("/api/dashboard")
    assert resp.status_code == 200
    return resp.json()


def test_open_pipeline_excludes_won_and_lost(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    # Won deal: excluded from open pipeline, counted in won revenue by month.
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "Won deal",
            "stage": "won",
            "value_cents": 10000,
            "probability": 100,
            "actual_close_date": "2026-01-15",
        },
    )
    # Lost deal: excluded from open pipeline.
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "Lost deal",
            "stage": "lost",
            "value_cents": 5000,
            "probability": 0,
        },
    )
    # Open deals: included with value × probability / 100.
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "New deal",
            "stage": "new",
            "value_cents": 10000,
            "probability": 10,
        },
    )
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "Qualified deal",
            "stage": "qualified",
            "value_cents": 20000,
            "probability": 25,
        },
    )

    data = _open_pipeline(client)
    # 10000*10/100 + 20000*25/100 = 1000 + 5000 = 6000
    assert data["open_pipeline_expected_value_cents"] == 6000.0


def test_won_revenue_by_month(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "January win",
            "stage": "won",
            "value_cents": 10000,
            "probability": 100,
            "actual_close_date": "2026-01-15",
        },
    )
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "February win",
            "stage": "won",
            "value_cents": 20000,
            "probability": 100,
            "actual_close_date": "2026-02-20",
        },
    )

    data = _open_pipeline(client)
    months = {
        row["month"]: row["won_value_cents"] for row in data["won_revenue_by_month"]
    }
    assert months.get("2026-01") == 10000
    assert months.get("2026-02") == 20000


def test_funnel_by_stage(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "N",
            "stage": "new",
            "value_cents": 10000,
            "probability": 10,
        },
    )
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "Q",
            "stage": "qualified",
            "value_cents": 20000,
            "probability": 25,
        },
    )

    data = _open_pipeline(client)
    assert data["funnel_by_stage"]["new"] == 10000
    assert data["funnel_by_stage"]["qualified"] == 20000
    assert data["funnel_by_stage"]["won"] == 0
    assert data["funnel_by_stage"]["lost"] == 0
