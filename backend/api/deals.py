"""Deals API router.

GET/POST list, GET/PATCH/DELETE one. On a stage change the probability
provided by the frontend is stored as provided, and a ``Moved from X to Y``
activity note is written and attached to the deal. All deletes are soft.
Error responses include a fix/next step.
"""

from datetime import date, datetime
import tomllib
from pathlib import Path

from fastapi import APIRouter, HTTPException
from sqlalchemy import select, update

from backend.database import engine
from backend import models

_CONFIG_PATH = Path(__file__).resolve().parents[1] / "config.toml"


def _load_config() -> dict:
    """Load backend configuration from ``config.toml`` (stdlib tomllib)."""
    with open(_CONFIG_PATH, "rb") as f:
        return tomllib.load(f)


STAGE_DEFAULT_PROBABILITY = _load_config().get("stage_default_probability", {})

router = APIRouter(prefix="/deals", tags=["deals"])

TABLE = models.deals
_ACTIVITIES = models.activities
_STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
_UPDATABLE_FIELDS = (
    "name",
    "organization_id",
    "contact_id",
    "stage",
    "value_cents",
    "probability",
    "expected_close_date",
    "actual_close_date",
    "position",
)


def _parse_date(value):
    if value is None:
        return None
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value))


def _not_found(item_type: str = "Deal") -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"{item_type} not found",
            "fix": "Check the ID and try again, or view the recycle bin to restore it.",
        },
    )


@router.get("")
def list_deals():
    query = (
        select(TABLE)
        .where(TABLE.c.deleted_at.is_(None))
        .order_by(TABLE.c.stage, TABLE.c.position, TABLE.c.created_at.desc())
    )
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return [dict(row) for row in rows]


@router.post("", status_code=201)
def create_deal(payload: dict):
    payload = payload or {}
    name = payload.get("name")
    if not name:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "Name is required",
                "fix": "Provide a 'name' field and try again.",
            },
        )
    organization_id = payload.get("organization_id")
    if organization_id is None:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "organization_id is required",
                "fix": "Provide the organization the deal belongs to.",
            },
        )
    stage = payload.get("stage", "new")
    if stage not in _STAGES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Invalid stage '{stage}'",
                "fix": f"Use one of: {', '.join(_STAGES)}.",
            },
        )
    value_cents = payload.get("value_cents", 0)
    if not isinstance(value_cents, int) or isinstance(value_cents, bool):
        raise HTTPException(
            status_code=400,
            detail={
                "error": "value_cents must be an integer (cents)",
                "fix": "Provide the deal amount as an integer number of cents, never a float.",
            },
        )
    probability = payload.get("probability", 0)
    if not isinstance(probability, int) or isinstance(probability, bool):
        raise HTTPException(
            status_code=400,
            detail={
                "error": "probability must be an integer (0-100)",
                "fix": "Provide the probability as an integer between 0 and 100.",
            },
        )
    now = datetime.now()
    values = {
        "organization_id": organization_id,
        "contact_id": payload.get("contact_id"),
        "name": name,
        "stage": stage,
        "value_cents": value_cents,
        "probability": probability,
        "expected_close_date": _parse_date(payload.get("expected_close_date")),
        "actual_close_date": _parse_date(payload.get("actual_close_date")),
        "position": payload.get("position", 0),
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        result = conn.execute(TABLE.insert().values(**values))
        deal_id = result.inserted_primary_key[0]
        row = conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
    return dict(row)


@router.get("/{deal_id}")
def get_deal(deal_id: int):
    with engine.connect() as conn:
        row = conn.execute(
            select(TABLE).where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
        ).mappings().first()
    if row is None:
        raise _not_found("Deal")
    return dict(row)


@router.patch("/{deal_id}")
def update_deal(deal_id: int, payload: dict):
    payload = payload or {}
    fields = {key: payload[key] for key in _UPDATABLE_FIELDS if key in payload}
    if not fields:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "No updatable fields provided",
                "fix": f"Provide at least one of: {', '.join(_UPDATABLE_FIELDS)}.",
            },
        )
    if "expected_close_date" in fields:
        fields["expected_close_date"] = _parse_date(fields["expected_close_date"])
    if "actual_close_date" in fields:
        fields["actual_close_date"] = _parse_date(fields["actual_close_date"])
    if "value_cents" in fields:
        vc = fields["value_cents"]
        if not isinstance(vc, int) or isinstance(vc, bool):
            raise HTTPException(
                status_code=400,
                detail={
                    "error": "value_cents must be an integer (cents)",
                    "fix": "Provide the deal amount as an integer number of cents, never a float.",
                },
            )
    if "probability" in fields:
        p = fields["probability"]
        if not isinstance(p, int) or isinstance(p, bool):
            raise HTTPException(
                status_code=400,
                detail={
                    "error": "probability must be an integer (0-100)",
                    "fix": "Provide the probability as an integer between 0 and 100.",
                },
            )
    if "stage" in fields and fields["stage"] not in _STAGES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Invalid stage '{fields['stage']}'",
                "fix": f"Use one of: {', '.join(_STAGES)}.",
            },
        )

    now = datetime.now()
    with engine.begin() as conn:
        deal = conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
        if deal is None:
            raise _not_found("Deal")

        previous_stage = deal["stage"]
        stage_changed = "stage" in fields and fields["stage"] != previous_stage

        # Stage change: the probability defaults to the new stage's default
        # (a manually provided value is stored and kept until the next stage
        # change). Write a "Moved from X to Y" activity note attached to the deal.
        if stage_changed:
            new_stage = fields["stage"]
            if "probability" not in fields:
                fields["probability"] = STAGE_DEFAULT_PROBABILITY.get(
                    new_stage, deal.get("probability", 0)
                )
            conn.execute(
                _ACTIVITIES.insert().values(
                    contact_id=None,
                    deal_id=deal_id,
                    type="note",
                    description=f"Moved from {previous_stage} to {new_stage}",
                    happened_at=now,
                    follow_up_date=None,
                    done=False,
                    created_at=now,
                    updated_at=now,
                )
            )

        fields["updated_at"] = now
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
            .values(**fields)
        )
        row = conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
    return dict(row)


@router.delete("/{deal_id}")
def delete_deal(deal_id: int):
    """Soft-delete a deal and its activities."""
    with engine.begin() as conn:
        deal = conn.execute(
            select(TABLE).where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
        ).mappings().first()
        if deal is None:
            raise _not_found("Deal")
        now = datetime.now()
        # Soft-delete the deal's activities first.
        conn.execute(
            update(_ACTIVITIES)
            .where(
                _ACTIVITIES.c.deal_id == deal_id,
                _ACTIVITIES.c.deleted_at.is_(None),
            )
            .values(deleted_at=now, updated_at=now)
        )
        # Soft-delete the deal.
        conn.execute(
            update(TABLE).where(TABLE.c.id == deal_id).values(deleted_at=now, updated_at=now)
        )
        deal = conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
    return {"deal": dict(deal)}
