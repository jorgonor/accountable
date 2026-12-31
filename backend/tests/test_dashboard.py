"""Dashboard aggregate tests: won revenue, open pipeline, funnel."""

from sqlalchemy import select
from sqlalchemy.dialects import postgresql, sqlite

from backend.api.dashboard import _month_expression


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


def _compiled_month_sql(dialect_name):
    statement = select(_month_expression(dialect_name).label("month"))
    dialect = postgresql.dialect() if dialect_name == "postgresql" else sqlite.dialect()
    return str(
        statement.compile(dialect=dialect, compile_kwargs={"literal_binds": True})
    )


def test_month_expression_uses_to_char_on_postgres():
    # Production runs Postgres, which has no strftime(): the dashboard
    # query must use to_char there or it fails with UndefinedFunction.
    sql = _compiled_month_sql("postgresql")
    assert "to_char" in sql
    assert "YYYY-MM" in sql
    assert "strftime" not in sql


def test_dashboard_currency_conversion_unrounded_and_half_up(client):
    from decimal import Decimal

    from backend.api.currencies import round_half_up_cents

    # Exactly-half rounds up, just-below-half rounds down (Decimal ROUND_HALF_UP).
    assert round_half_up_cents(Decimal("5000.5")) == 5001
    assert round_half_up_cents(Decimal("5000.49")) == 5000
    assert round_half_up_cents(Decimal("2500.25")) == 2500

    client.put("/api/exchange-rates/EUR", json={"rate": 3})
    org = client.post(
        "/api/organizations", json={"name": "Acme", "currencies": ["USD", "EUR"]}
    ).json()
    for name in ("W1", "W2"):
        resp = client.post(
            "/api/deals",
            json={
                "organization_id": org["id"],
                "name": name,
                "stage": "won",
                "value_cents": 100,
                "probability": 100,
                "currency": "EUR",
                "actual_close_date": "2026-01-15",
            },
        )
        assert resp.status_code == 201, resp.text
    data = client.get("/api/dashboard?currency=USD").json()
    assert data["currency"] == "USD"
    months = {r["month"]: r["won_value_cents"] for r in data["won_revenue_by_month"]}
    # 100/3 + 100/3 = 66.666.. unrounded -> 67 (per-deal rounding would give 66).
    assert months["2026-01"] == 67
    # Into EUR: USD deals convert the other way.
    client.post(
        "/api/deals",
        json={
            "organization_id": org["id"],
            "name": "U",
            "stage": "won",
            "value_cents": 100,
            "probability": 100,
            "actual_close_date": "2026-02-01",
        },
    )
    data_eur = client.get("/api/dashboard?currency=EUR").json()
    months_eur = {
        r["month"]: r["won_value_cents"] for r in data_eur["won_revenue_by_month"]
    }
    assert months_eur["2026-02"] == 300
    assert months_eur["2026-01"] == 200
    # Unrated display currency refused.
    resp = client.get("/api/dashboard?currency=GBP")
    assert resp.status_code == 422
    assert "fix" in resp.json()["detail"]


def test_month_expression_uses_strftime_on_sqlite():
    sql = _compiled_month_sql("sqlite")
    assert "strftime" in sql
    assert "%Y-%m" in sql
    assert "to_char" not in sql
