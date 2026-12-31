"""Exchange rates: manual save, mocked provider preview/import, failures."""

import httpx

from backend.api import exchange_rates as fx
from backend.database import engine
from backend import models


def _rates(client):
    return {
        r["currency"]: r["rate"]
        for r in client.get("/api/exchange-rates").json()["rates"]
    }


def _audit_count():
    with engine.connect() as conn:
        return len(conn.execute(models.audit_log.select()).mappings().all())


def test_get_rates_usd_fixed_and_unset_distinct(client):
    rates = _rates(client)
    assert rates["USD"] == 1
    assert rates["EUR"] is None
    assert rates["CHF"] is None
    assert rates["GBP"] is None


def test_manual_save_positive_and_audit(client):
    resp = client.put("/api/exchange-rates/EUR", json={"rate": 0.92})
    assert resp.status_code == 200
    assert _rates(client)["EUR"] == 0.92
    entries = client.get(
        "/api/audit-log?entity_type=exchange_rate&entity_ref=EUR"
    ).json()["entries"]
    assert len(entries) == 1
    assert entries[0]["field"] == "rate"
    assert entries[0]["previous_value"] is None
    assert entries[0]["new_value"] == "0.92"
    # Second save edits.
    client.put("/api/exchange-rates/EUR", json={"rate": 0.9})
    entries = client.get(
        "/api/audit-log?entity_type=exchange_rate&entity_ref=EUR"
    ).json()["entries"]
    assert entries[0]["action"] == "edit"
    assert entries[0]["previous_value"] == "0.92"
    assert entries[0]["new_value"] == "0.9"


def test_manual_save_rejects_usd_zero_negative_and_no_delete(client):
    assert client.put("/api/exchange-rates/USD", json={"rate": 2}).status_code == 422
    assert client.put("/api/exchange-rates/EUR", json={"rate": 0}).status_code == 422
    assert client.put("/api/exchange-rates/EUR", json={"rate": -1}).status_code == 422
    assert client.put("/api/exchange-rates/JPY", json={"rate": 1}).status_code == 422
    client.put("/api/exchange-rates/EUR", json={"rate": 0.92})
    assert client.delete("/api/exchange-rates/EUR").status_code == 405
    assert _rates(client)["EUR"] == 0.92


def test_preview_mocked_returns_stored_vs_fetched_without_persisting_or_auditing(
    client, monkeypatch
):
    client.put("/api/exchange-rates/EUR", json={"rate": 0.9})
    before = _audit_count()
    monkeypatch.setattr(
        fx, "fetch_provider_rates", lambda: {"EUR": 0.95, "CHF": 0.88, "GBP": 0.79}
    )
    resp = client.post("/api/exchange-rates/preview-import", json={})
    assert resp.status_code == 200
    preview = {c["currency"]: c for c in resp.json()["currencies"]}
    assert preview["EUR"]["current_rate"] == 0.9
    assert preview["EUR"]["fetched_rate"] == 0.95
    assert preview["CHF"]["current_rate"] is None
    assert _rates(client)["EUR"] == 0.9
    assert _rates(client)["CHF"] is None
    assert _audit_count() == before


def test_confirmed_import_only_named_currencies_with_audit(client, monkeypatch):
    client.put("/api/exchange-rates/EUR", json={"rate": 0.9})
    before = _audit_count()
    monkeypatch.setattr(
        fx, "fetch_provider_rates", lambda: {"EUR": 0.95, "CHF": 0.88, "GBP": 0.79}
    )
    fetched = {
        c["currency"]: c["fetched_rate"]
        for c in client.post("/api/exchange-rates/preview-import", json={}).json()[
            "currencies"
        ]
    }
    resp = client.post(
        "/api/exchange-rates/import", json={"rates": {"CHF": fetched["CHF"]}}
    )
    assert resp.status_code == 200
    rates = _rates(client)
    assert rates["EUR"] == 0.9
    assert rates["CHF"] == 0.88
    assert rates["GBP"] is None
    assert _audit_count() == before + 1
    entries = client.get(
        "/api/audit-log?entity_type=exchange_rate&entity_ref=CHF"
    ).json()["entries"]
    assert len(entries) == 1 and entries[0]["new_value"] == "0.88"
    # Import rejects USD / non-positive and writes nothing extra.
    assert (
        client.post(
            "/api/exchange-rates/import", json={"rates": {"USD": 1}}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/exchange-rates/import", json={"rates": {"EUR": 0}}
        ).status_code
        == 422
    )
    assert _audit_count() == before + 1


class _FakeResponse:
    def __init__(self, payload=None, status=200):
        self._payload = payload or {}
        self.status_code = status

    def raise_for_status(self):
        if self.status_code >= 400:
            request = httpx.Request("GET", fx.PROVIDER_URL)
            response = httpx.Response(self.status_code, request=request)
            raise httpx.HTTPStatusError("err", request=request, response=response)

    def json(self):
        return self._payload


def test_provider_timeout_error_and_429_leave_rates_untouched(client, monkeypatch):
    client.put("/api/exchange-rates/EUR", json={"rate": 0.9})

    def timeout(*a, **k):
        raise httpx.TimeoutException("slow")

    monkeypatch.setattr(fx.httpx, "get", timeout)
    resp = client.post("/api/exchange-rates/preview-import", json={})
    assert resp.status_code == 502
    assert "fix" in resp.json()["detail"]
    assert _rates(client)["EUR"] == 0.9

    monkeypatch.setattr(fx.httpx, "get", lambda *a, **k: _FakeResponse(status=429))
    resp = client.post("/api/exchange-rates/preview-import", json={})
    assert resp.status_code == 502
    assert _rates(client)["EUR"] == 0.9

    monkeypatch.setattr(
        fx.httpx,
        "get",
        lambda *a, **k: _FakeResponse(
            {"result": "error", "rates": {"EUR": 0.5, "CHF": 0.5, "GBP": 0.5}}
        ),
    )
    assert client.post("/api/exchange-rates/preview-import", json={}).status_code == 502

    monkeypatch.setattr(
        fx.httpx,
        "get",
        lambda *a, **k: _FakeResponse({"result": "success", "rates": {"EUR": 0.5}}),
    )
    assert client.post("/api/exchange-rates/preview-import", json={}).status_code == 502
    assert _rates(client)["EUR"] == 0.9
    assert _rates(client)["CHF"] is None
