"""Pipeline API router.

GET deals grouped by stage with ``position`` (board payload). Accepts
``?currency=`` for converted column totals; each deal keeps its own
currency and original value.
"""

from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select

from backend.api.currencies import (
    convert_amount,
    rate_map,
    round_half_up_cents,
    validate_display_currency,
)
from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/pipeline",
    tags=["pipeline"],
    dependencies=[Depends(get_current_user)],
)

DEALS = models.deals
_STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")


@router.get("")
def get_pipeline(currency: str = Query(default="USD")):
    display = currency.upper()
    columns = []
    with engine.connect() as conn:
        rates = rate_map(conn)
        validate_display_currency(display, rates=rates)
        for stage in _STAGES:
            rows = (
                conn.execute(
                    select(DEALS)
                    .where(DEALS.c.stage == stage, DEALS.c.deleted_at.is_(None))
                    .order_by(DEALS.c.position.asc(), DEALS.c.created_at.asc())
                )
                .mappings()
                .all()
            )
            deals = [dict(row) for row in rows]
            total = Decimal("0")
            for deal in deals:
                cur = deal.get("currency") or "USD"
                if rates.get(cur) is None:
                    continue
                total += convert_amount(deal["value_cents"], cur, display, rates)
            columns.append(
                {
                    "stage": stage,
                    "deals": deals,
                    "total_value_cents": round_half_up_cents(total),
                }
            )
    return {"columns": columns, "currency": display}
