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

from fastapi import APIRouter, Depends
from sqlalchemy import func, select

from backend.api.attribution import attributed, email_map_for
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


@router.get("")
def get_dashboard():
    now = datetime.now()
    today = now.date()

    with engine.connect() as conn:
        # Won revenue by month (line chart), based on actual_close_date.
        won_rows = (
            conn.execute(
                select(
                    _month_expression(conn.dialect.name).label("month"),
                    func.sum(DEALS.c.value_cents).label("won_value_cents"),
                )
                .where(
                    DEALS.c.stage == "won",
                    DEALS.c.deleted_at.is_(None),
                    DEALS.c.actual_close_date.is_not(None),
                )
                .group_by("month")
                .order_by("month")
            )
            .mappings()
            .all()
        )
        won_revenue_by_month = [
            {"month": row["month"], "won_value_cents": int(row["won_value_cents"] or 0)}
            for row in won_rows
        ]

        # Open pipeline expected revenue, excluding won/lost.
        open_row = conn.execute(
            select(func.sum(DEALS.c.value_cents * DEALS.c.probability / 100)).where(
                DEALS.c.stage.in_(_OPEN_STAGES),
                DEALS.c.deleted_at.is_(None),
            )
        ).scalar()
        open_pipeline_expected_value_cents = float(open_row or 0)

        # Funnel value by stage (bar chart), one row per stage.
        funnel_rows = (
            conn.execute(
                select(
                    DEALS.c.stage, func.sum(DEALS.c.value_cents).label("value_cents")
                )
                .where(DEALS.c.deleted_at.is_(None))
                .group_by(DEALS.c.stage)
            )
            .mappings()
            .all()
        )
        funnel_by_stage = {
            row["stage"]: int(row["value_cents"] or 0) for row in funnel_rows
        }
        funnel_by_stage = {stage: funnel_by_stage.get(stage, 0) for stage in _STAGES}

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
