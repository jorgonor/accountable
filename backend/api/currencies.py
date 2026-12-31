"""Fixed currency set, exchange-rate map, Decimal conversion and validation."""

from decimal import ROUND_HALF_UP, Decimal

from fastapi import HTTPException
from sqlalchemy import select

from backend import models

FIXED_CURRENCIES = ("USD", "EUR", "CHF", "GBP")
FOREIGN_CURRENCIES = ("EUR", "CHF", "GBP")
USD = "USD"


def to_decimal(value) -> Decimal:
    return Decimal(str(value))


def rate_map(conn) -> dict[str, Decimal | None]:
    """Current stored rates; USD is always 1 and never stored. Unset -> None."""
    rates: dict[str, Decimal | None] = {c: None for c in FIXED_CURRENCIES}
    rates[USD] = Decimal("1")
    rows = conn.execute(select(models.exchange_rates)).mappings().all()
    for row in rows:
        if row["currency"] in FOREIGN_CURRENCIES:
            rates[row["currency"]] = to_decimal(row["rate"])
    return rates


def has_rate(rates: dict, currency: str) -> bool:
    return currency == USD or rates.get(currency) is not None


def organization_currencies(conn, organization_id: int) -> list[str]:
    rows = (
        conn.execute(
            select(models.organization_currencies.c.currency).where(
                models.organization_currencies.c.organization_id == organization_id
            )
        )
        .scalars()
        .all()
    )
    return [c for c in FIXED_CURRENCIES if c in rows]


def convert_amount(
    amount_cents, from_currency: str, to_currency: str, rates: dict
) -> Decimal:
    """Unrounded converted minor-unit amount: amount / rate[from] * rate[display]."""
    amount = to_decimal(amount_cents)
    return amount / rates[from_currency] * rates[to_currency]


def round_half_up_cents(value: Decimal) -> int:
    return int(to_decimal(value).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def converted_cents(
    amount_cents, from_currency: str, to_currency: str, rates: dict
) -> int:
    return round_half_up_cents(
        convert_amount(amount_cents, from_currency, to_currency, rates)
    )


def validate_display_currency(
    currency: str, rates: dict | None = None, conn=None
) -> str:
    if currency not in FIXED_CURRENCIES:
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Unknown currency '{currency}'",
                "fix": f"Use one of: {', '.join(FIXED_CURRENCIES)}.",
            },
        )
    if rates is None:
        if conn is None:
            raise ValueError("rates or conn required")
        rates = rate_map(conn)
    if not has_rate(rates, currency):
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"No exchange rate is set for {currency}.",
                "fix": f"Set a {currency} rate on the Exchange Rates page first.",
            },
        )
    return currency


def validate_deal_currency(
    conn, organization_id: int, currency: str, rates: dict | None = None
) -> None:
    """Refuse (422, with fix) unless currency is allowed for the org and rated."""
    if currency not in FIXED_CURRENCIES:
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Unknown currency '{currency}'",
                "fix": f"Use one of: {', '.join(FIXED_CURRENCIES)}.",
            },
        )
    allowed = organization_currencies(conn, organization_id)
    if currency not in allowed:
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Currency {currency} is not allowed for this organization.",
                "fix": f"Allow {currency} for the organization first.",
            },
        )
    if rates is None:
        rates = rate_map(conn)
    if not has_rate(rates, currency):
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Currency {currency} has no exchange rate.",
                "fix": f"Set a {currency} exchange rate on the Exchange Rates page.",
            },
        )
