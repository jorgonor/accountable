"""Pipeline API router.

GET deals grouped by stage with ``position`` (board payload). One column per
stage: New, Qualified, Proposal, Negotiation, Won, Lost.
"""

from fastapi import APIRouter, Depends
from sqlalchemy import select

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
def get_pipeline():
    columns = []
    with engine.connect() as conn:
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
            columns.append({"stage": stage, "deals": [dict(row) for row in rows]})
    return {"columns": columns}
