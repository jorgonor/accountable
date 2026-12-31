"""Exchange rates API: current set, manual save, provider preview + confirm."""

import os
from datetime import datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from backend.api import audit as audit_module
from backend.api.currencies import (
    FIXED_CURRENCIES,
    FOREIGN_CURRENCIES,
    rate_map,
    to_decimal,
)
from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/exchange-rates",
    tags=["exchange-rates"],
    dependencies=[Depends(get_current_user)],
)

PROVIDER_URL = "https://open.er-api.com/v6/latest/USD"
TABLE = models.exchange_rates


def _provider_error(fix: str) -> HTTPException:
    return HTTPException(
        status_code=502,
        detail={
            "error": "Could not fetch exchange rates from the provider.",
            "fix": fix,
        },
    )


def fetch_provider_rates() -> dict:
    """Single injectable provider boundary. Tests mock this; e2e uses env stub."""
    stub = os.getenv("ACCOUNTABLE_EXCHANGE_RATE_STUB", "").strip().lower()
    if stub == "success":
        return {"EUR": 0.92, "CHF": 0.88, "GBP": 0.79}
    if stub == "throttled":
        raise _provider_error(
            "The provider is throttling (HTTP 429). Try again in about 20 minutes; "
            "your stored rates are unchanged."
        )
    if stub == "error":
        raise _provider_error(
            "The provider returned an error. Try again later; "
            "your stored rates are unchanged."
        )
    try:
        resp = httpx.get(PROVIDER_URL, timeout=10)
        resp.raise_for_status()
        data = resp.json()
    except httpx.HTTPStatusError as exc:
        if exc.response is not None and exc.response.status_code == 429:
            raise _provider_error(
                "The provider is throttling (HTTP 429). Try again in about 20 minutes; "
                "your stored rates are unchanged."
            ) from exc
        raise _provider_error(
            "The provider returned an error. Try again later; "
            "your stored rates are unchanged."
        ) from exc
    except Exception as exc:  # timeout, connection, malformed JSON
        raise _provider_error(
            "The provider could not be reached. Try again later; "
            "your stored rates are unchanged."
        ) from exc
    if not isinstance(data, dict) or data.get("result") != "success":
        raise _provider_error(
            "The provider did not return a successful response. Try again later; "
            "your stored rates are unchanged."
        )
    rates = data.get("rates")
    if not isinstance(rates, dict):
        raise _provider_error(
            "The provider response had no rates. Try again later; "
            "your stored rates are unchanged."
        )
    result = {}
    for currency in FOREIGN_CURRENCIES:
        value = rates.get(currency)
        if (
            value is None
            or not isinstance(value, (int, float))
            or isinstance(value, bool)
            or to_decimal(value) <= 0
        ):
            raise _provider_error(
                f"The provider response was missing a positive {currency} rate. "
                "Try again later; your stored rates are unchanged."
            )
        result[currency] = value
    return result


def _serialize_rates(conn) -> list[dict]:
    rates = rate_map(conn)
    out = []
    for currency in FIXED_CURRENCIES:
        value = rates[currency]
        out.append(
            {"currency": currency, "rate": float(value) if value is not None else None}
        )
    return out


@router.get("")
def list_exchange_rates():
    with engine.connect() as conn:
        rates = _serialize_rates(conn)
    return {"rates": rates}


def _validate_rate_value(currency: str, value):
    if currency not in FOREIGN_CURRENCIES:
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Currency '{currency}' cannot be edited here."
                if currency == "USD"
                else f"Unknown currency '{currency}'",
                "fix": "USD is fixed at 1. Set a positive EUR, CHF or GBP rate."
                if currency == "USD"
                else f"Use one of: {', '.join(FOREIGN_CURRENCIES)}.",
            },
        )
    if value is None or isinstance(value, bool) or not isinstance(value, (int, float)):
        # Accept numeric strings from clients too.
        try:
            value = float(value)
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "Rate must be a positive number.",
                    "fix": "Enter a positive number, e.g. 0.92 for EUR.",
                },
            )
    dec = to_decimal(value)
    if dec <= 0:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "Rate must be a positive number.",
                "fix": "Enter a positive number, e.g. 0.92 for EUR.",
            },
        )
    return dec


def _save_rate(conn, currency: str, dec_value, actor_id) -> None:
    existing = (
        conn.execute(select(TABLE).where(TABLE.c.currency == currency))
        .mappings()
        .first()
    )
    previous = existing["rate"] if existing else None
    now = datetime.now()
    if existing is None:
        conn.execute(
            TABLE.insert().values(
                currency=currency,
                rate=float(dec_value),
                updated_by_id=actor_id,
                updated_at=now,
            )
        )
        action = "add"
    else:
        conn.execute(
            TABLE.update()
            .where(TABLE.c.currency == currency)
            .values(rate=float(dec_value), updated_by_id=actor_id, updated_at=now)
        )
        action = "edit"
    audit_module.write_entry(
        conn,
        actor_id,
        "exchange_rate",
        currency,
        action,
        "rate",
        previous,
        float(dec_value),
    )


@router.put("/{currency}")
def put_exchange_rate(
    currency: str, payload: dict, user: dict = Depends(get_current_user)
):
    payload = payload or {}
    dec = _validate_rate_value(currency, payload.get("rate"))
    with engine.begin() as conn:
        _save_rate(conn, currency, dec, user["id"])
        rates = _serialize_rates(conn)
    return {"rates": rates, "currency": currency, "rate": float(dec)}


@router.post("/preview-import")
def preview_import():
    fetched = fetch_provider_rates()
    with engine.connect() as conn:
        current = rate_map(conn)
    preview = []
    for currency in FOREIGN_CURRENCIES:
        fetched_dec = to_decimal(fetched[currency])
        current_dec = current[currency]
        preview.append(
            {
                "currency": currency,
                "current_rate": float(current_dec) if current_dec is not None else None,
                "fetched_rate": float(fetched_dec),
                "change": float(fetched_dec - current_dec)
                if current_dec is not None
                else None,
            }
        )
    return {"currencies": preview}


@router.post("/import")
def import_rates(payload: dict, user: dict = Depends(get_current_user)):
    payload = payload or {}
    rates_in = payload.get("rates") or payload.get("currencies") or {}
    if not isinstance(rates_in, dict) or not rates_in:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "No currencies were confirmed for import.",
                "fix": "Tick at least one currency in the preview first.",
            },
        )
    validated = {}
    for currency, value in rates_in.items():
        if isinstance(value, dict):
            value = value.get("rate") or value.get("fetched_rate")
        validated[currency] = _validate_rate_value(currency, value)
    with engine.begin() as conn:
        for currency, dec in validated.items():
            _save_rate(conn, currency, dec, user["id"])
        rates = _serialize_rates(conn)
    return {"rates": rates}
