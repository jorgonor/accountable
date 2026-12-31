"""Dashboard API router.

GET aggregates:
- won revenue by month (line chart)
- open pipeline expected revenue = sum(value_cents × probability / 100),
  excluding won/lost
- funnel value by stage (bar chart)
- recent activity list
- upcoming / overdue follow-ups
"""

from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select

from backend.api.attribution import attributed, email_map_for
from backend.api.currencies import (
    convert_amount,
    rate_map,
    round_half_up_cents,
    to_decimal,
    validate_display_currency,
)
from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/dashboard",
    tags=["dashboard"],
    dependencies=[Depends(get_current_user)],
)

DEALS = models.deals
ACTIVITIES = models.activities
_STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
_OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")


def _month_expression(dialect_name: str):
    """SQL expression for a ``YYYY-MM`` month bucket of ``actual_close_date``.

    ``strftime`` exists only in SQLite; Postgres (production) has no such
    function and errors with UndefinedFunction, so it uses ``to_char`` with
    the equivalent ``YYYY-MM`` pattern. SQLite (tests/dev) keeps ``strftime``.
    """
    if dialect_name == "postgresql":
        return func.to_char(DEALS.c.actual_close_date, "YYYY-MM")
    return func.strftime("%Y-%m", DEALS.c.actual_close_date)


def _converted_sum(rows, amount_key, display, rates) -> int:
    """Sum unrounded converted values per currency, round half-up once at the end."""
    total = Decimal("0")
    for row in rows:
        currency = row["currency"] or "USD"
        amount = row[amount_key] or 0
        if rates.get(currency) is None:
            continue
        total += convert_amount(amount, currency, display, rates)
    return round_half_up_cents(total)


@router.get("")
def get_dashboard(currency: str = Query(default="USD")):
    display = currency.upper()
    now = datetime.now()
    today = now.date()

    with engine.connect() as conn:
        rates = rate_map(conn)
        validate_display_currency(display, rates=rates)
        # Won revenue by month per currency, converted in Python.
        won_rows = (
            conn.execute(
                select(
                    _month_expression(conn.dialect.name).label("month"),
                    DEALS.c.currency.label("currency"),
                    func.sum(DEALS.c.value_cents).label("won_value_cents"),
                )
                .where(
                    DEALS.c.stage == "won",
                    DEALS.c.deleted_at.is_(None),
                    DEALS.c.actual_close_date.is_not(None),
                )
                .group_by("month", DEALS.c.currency)
                .order_by("month")
            )
            .mappings()
            .all()
        )
        won_by_month: dict[str, list] = {}
        for row in won_rows:
            won_by_month.setdefault(row["month"], []).append(row)
        won_revenue_by_month = [
            {
                "month": month,
                "won_value_cents": _converted_sum(
                    rows, "won_value_cents", display, rates
                ),
            }
            for month, rows in sorted(won_by_month.items())
        ]

        # Open pipeline expected revenue per deal, excluding won/lost.
        open_rows = (
            conn.execute(
                select(
                    DEALS.c.currency.label("currency"),
                    DEALS.c.value_cents,
                    DEALS.c.probability,
                ).where(
                    DEALS.c.stage.in_(_OPEN_STAGES),
                    DEALS.c.deleted_at.is_(None),
                )
            )
            .mappings()
            .all()
        )
        open_total = Decimal("0")
        for row in open_rows:
            cur = row["currency"] or "USD"
            if rates.get(cur) is None:
                continue
            expected = (
                to_decimal(row["value_cents"])
                * to_decimal(row["probability"])
                / Decimal("100")
            )
            open_total += convert_amount(expected, cur, display, rates)
        open_pipeline_expected_value_cents = float(round_half_up_cents(open_total))

        # Funnel value by stage per currency.
        funnel_rows = (
            conn.execute(
                select(
                    DEALS.c.stage,
                    DEALS.c.currency.label("currency"),
                    func.sum(DEALS.c.value_cents).label("value_cents"),
                )
                .where(DEALS.c.deleted_at.is_(None))
                .group_by(DEALS.c.stage, DEALS.c.currency)
            )
            .mappings()
            .all()
        )
        funnel_by_stage_raw: dict[str, list] = {}
        for row in funnel_rows:
            funnel_by_stage_raw.setdefault(row["stage"], []).append(row)
        funnel_by_stage = {
            stage: _converted_sum(
                funnel_by_stage_raw.get(stage, []), "value_cents", display, rates
            )
            for stage in _STAGES
        }

        # Recent activity list, newest first.
        recent_rows = (
            conn.execute(
                select(ACTIVITIES)
                .where(ACTIVITIES.c.deleted_at.is_(None))
                .order_by(
                    ACTIVITIES.c.happened_at.desc(), ACTIVITIES.c.created_at.desc()
                )
                .limit(20)
            )
            .mappings()
            .all()
        )
        recent_activities = [dict(row) for row in recent_rows]

        # Upcoming / overdue follow-ups (not done, follow-up date set).
        upcoming_rows = (
            conn.execute(
                select(ACTIVITIES)
                .where(
                    ACTIVITIES.c.deleted_at.is_(None),
                    ACTIVITIES.c.done.is_(False),
                    ACTIVITIES.c.follow_up_date.is_not(None),
                    ACTIVITIES.c.follow_up_date >= today,
                )
                .order_by(ACTIVITIES.c.follow_up_date.asc())
            )
            .mappings()
            .all()
        )
        overdue_rows = (
            conn.execute(
                select(ACTIVITIES)
                .where(
                    ACTIVITIES.c.deleted_at.is_(None),
                    ACTIVITIES.c.done.is_(False),
                    ACTIVITIES.c.follow_up_date.is_not(None),
                    ACTIVITIES.c.follow_up_date < today,
                )
                .order_by(ACTIVITIES.c.follow_up_date.asc())
            )
            .mappings()
            .all()
        )

    upcoming_follow_ups = [dict(row) for row in upcoming_rows]
    overdue_follow_ups = [dict(row) for row in overdue_rows]
    # One users query resolves attribution emails for all three lists.
    email_map = email_map_for(
        [*recent_activities, *upcoming_follow_ups, *overdue_follow_ups]
    )

    return {
        "currency": display,
        "won_revenue_by_month": won_revenue_by_month,
        "open_pipeline_expected_value_cents": open_pipeline_expected_value_cents,
        "funnel_by_stage": funnel_by_stage,
        "recent_activities": [attributed(row, email_map) for row in recent_activities],
        "upcoming_follow_ups": [
            attributed(row, email_map) for row in upcoming_follow_ups
        ],
        "overdue_follow_ups": [
            attributed(row, email_map) for row in overdue_follow_ups
        ],
    }
