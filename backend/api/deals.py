"""Deals API router.

GET/POST list (supports ``?search=``), GET/PATCH/DELETE one. On a stage change
the probability provided by the frontend is stored as provided, and a ``Moved
from X to Y`` activity note is written and attached to the deal. All deletes are
soft. Error responses include a fix/next step.

Card order is persisted per stage: ``deals.position`` is a dense 1..N sequence
within each stage column. A PATCH that changes ``stage`` or ``position``
reindexes the affected stage column(s) in one transaction, so the board's drop
order survives a refresh.

Every route requires authentication (Supabase JWT, or the test auth fallback);
creates record ``created_by_id``/``updated_by_id`` and updates record
``updated_by_id`` from the authenticated user.
"""

from datetime import date, datetime
import tomllib
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update

from backend.api import audit as audit_module
from backend.api.attribution import attributed, attributed_many
from backend.api.currencies import validate_deal_currency
from backend.api.search import ilike_any
from backend.auth import get_current_user
from backend.database import engine
from backend import models

_CONFIG_PATH = Path(__file__).resolve().parents[1] / "config.toml"


def _load_config() -> dict:
    """Load backend configuration from ``config.toml`` (stdlib tomllib)."""
    with open(_CONFIG_PATH, "rb") as f:
        return tomllib.load(f)


STAGE_DEFAULT_PROBABILITY = _load_config().get("stage_default_probability", {})

router = APIRouter(
    prefix="/deals",
    tags=["deals"],
    dependencies=[Depends(get_current_user)],
)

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
    "currency",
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


def reindex_stage_positions(
    conn,
    stage: str,
    now: datetime,
    moved_id: int | None = None,
    moved_position: int | None = None,
    append_ids: tuple[int, ...] = (),
) -> None:
    """Rewrite one stage column's positions to a dense 1..N sequence.

    Active deals keep their current relative order (position asc, created_at
    asc, id asc). ``moved_id``, when active in this stage, is placed at the
    1-based ``moved_position`` slot (clamped to the column; appended to the
    end when no position is given). ``append_ids`` are moved to the end of
    the column, in the order given. Used to persist the board's drop order
    and to place restored deals back onto the board.
    """
    ids = list(
        conn.execute(
            select(TABLE.c.id)
            .where(TABLE.c.stage == stage, TABLE.c.deleted_at.is_(None))
            .order_by(
                TABLE.c.position.asc(), TABLE.c.created_at.asc(), TABLE.c.id.asc()
            )
        ).scalars()
    )
    appended = [deal_id for deal_id in append_ids if deal_id in ids]
    if appended:
        ids = [deal_id for deal_id in ids if deal_id not in appended]
        ids.extend(appended)
    if moved_id is not None and moved_id in ids:
        ids.remove(moved_id)
        if moved_position is None:
            slot = len(ids)
        else:
            slot = min(max(int(moved_position), 1), len(ids) + 1) - 1
        ids.insert(slot, moved_id)
    for position, deal_id in enumerate(ids, start=1):
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == deal_id)
            .values(position=position, updated_at=now)
        )


@router.get("")
def list_deals(search: str | None = Query(default=None)):
    query = select(TABLE).where(TABLE.c.deleted_at.is_(None))
    if search is not None and search.strip():
        query = query.where(ilike_any(search.strip(), [TABLE.c.name]))
    query = query.order_by(TABLE.c.stage, TABLE.c.position, TABLE.c.created_at.desc())
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return attributed_many(rows)


@router.post("", status_code=201)
def create_deal(payload: dict, user: dict = Depends(get_current_user)):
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
                "fix": "Provide the deal amount as an integer number of cents.",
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
    position = payload.get("position")
    if position is not None and (
        not isinstance(position, int) or isinstance(position, bool)
    ):
        raise HTTPException(
            status_code=400,
            detail={
                "error": "position must be an integer (card order within its stage)",
                "fix": "Provide the position as an integer, or omit it to append.",
            },
        )
    currency = payload.get("currency") or "USD"
    now = datetime.now()
    values = {
        "organization_id": organization_id,
        "contact_id": payload.get("contact_id"),
        "name": name,
        "stage": stage,
        "value_cents": value_cents,
        "probability": probability,
        "currency": currency,
        "expected_close_date": _parse_date(payload.get("expected_close_date")),
        "actual_close_date": _parse_date(payload.get("actual_close_date")),
        "position": position,
        "created_by_id": user["id"],
        "updated_by_id": user["id"],
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        validate_deal_currency(conn, organization_id, currency)
        if values["position"] is None:
            # New deals join the end of their stage column: positions are a
            # dense 1..N sequence per stage.
            highest = conn.execute(
                select(func.coalesce(func.max(TABLE.c.position), 0)).where(
                    TABLE.c.stage == stage,
                    TABLE.c.deleted_at.is_(None),
                )
            ).scalar_one()
            values["position"] = highest + 1
        result = conn.execute(TABLE.insert().values(**values))
        pk = result.inserted_primary_key
        if pk is None:
            raise _not_found("Deal")
        deal_id = pk[0]
        audit_module.audit_create(
            conn,
            user["id"],
            "deal",
            deal_id,
            {
                k: values.get(k)
                for k in (
                    "name",
                    "organization_id",
                    "contact_id",
                    "stage",
                    "currency",
                    "value_cents",
                    "probability",
                    "expected_close_date",
                    "actual_close_date",
                )
            },
        )
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
        )
        if row is None:
            raise _not_found("Deal")
    return attributed(row)


@router.get("/{deal_id}")
def get_deal(deal_id: int):
    with engine.connect() as conn:
        row = (
            conn.execute(
                select(TABLE).where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
            )
            .mappings()
            .first()
        )
    if row is None:
        raise _not_found("Deal")
    return attributed(row)


def _parse_update_fields(payload: dict) -> dict:
    """Validate and parse the updatable fields for PATCH /deals/{deal_id}."""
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
                    "fix": "Provide the deal amount as an integer number of cents.",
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
    if "position" in fields:
        p = fields["position"]
        if not isinstance(p, int) or isinstance(p, bool):
            raise HTTPException(
                status_code=400,
                detail={
                    "error": "position must be an integer",
                    "fix": "Provide the position as an integer, or omit it.",
                },
            )
    return fields


@router.patch("/{deal_id}")
def update_deal(deal_id: int, payload: dict, user: dict = Depends(get_current_user)):
    fields = _parse_update_fields(payload)

    now = datetime.now()
    with engine.begin() as conn:
        deal = (
            conn.execute(
                select(TABLE).where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
            )
            .mappings()
            .first()
        )
        if deal is None:
            raise _not_found("Deal")

        deal = dict(deal)
        previous_stage = deal["stage"]
        stage_changed = "stage" in fields and fields["stage"] != previous_stage

        if "organization_id" in fields or "currency" in fields:
            validate_deal_currency(
                conn,
                fields.get("organization_id", deal["organization_id"]),
                fields.get("currency", deal.get("currency") or "USD"),
            )
        if stage_changed and "probability" not in fields:
            fields["probability"] = STAGE_DEFAULT_PROBABILITY.get(
                fields["stage"], deal.get("probability", 0)
            )

        fields["updated_by_id"] = user["id"]
        fields["updated_at"] = now
        result = conn.execute(
            update(TABLE)
            .where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
            .values(**fields)
        )
        if result.rowcount == 0:
            raise _not_found("Deal")

        # Stage change: the probability defaults to the new stage's default
        # (a manually provided value is stored and kept until the next stage
        # change). Write a "Moved from X to Y" activity note attached to the deal.
        # The note is written only after we know the deal UPDATE matched a live
        # (non-soft-deleted) row, so a PATCH on an already-deleted deal cannot
        # spuriously create an activity.
        if stage_changed:
            new_stage = fields["stage"]
            conn.execute(
                _ACTIVITIES.insert().values(
                    contact_id=None,
                    deal_id=deal_id,
                    type="note",
                    description=f"Moved from {previous_stage} to {new_stage}",
                    happened_at=now,
                    follow_up_date=None,
                    done=False,
                    created_by_id=user["id"],
                    updated_by_id=user["id"],
                    created_at=now,
                    updated_at=now,
                )
            )
        # Persist the board order: reindex the affected stage column(s) so the
        # dropped card — and every card it shifted — keeps its place after a
        # refresh. Positions stay a dense 1..N sequence per stage, which also
        # removes the position collisions that made GET /api/pipeline fall
        # back to created_at order.
        if "position" in fields or stage_changed:
            target_stage = fields.get("stage", previous_stage)
            reindex_stage_positions(
                conn,
                target_stage,
                now,
                moved_id=deal_id,
                moved_position=fields.get("position"),
            )
            if stage_changed:
                # Close the gap the moved deal left in its source column.
                reindex_stage_positions(conn, previous_stage, now)
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
        )
        if row is None:
            raise _not_found("Deal")
        audit_module.audit_edit(
            conn,
            user["id"],
            "deal",
            deal_id,
            deal,
            dict(row),
            [k for k in fields.keys() if k not in ("updated_by_id", "updated_at")],
        )
    return attributed(row)


@router.delete("/{deal_id}")
def delete_deal(deal_id: int, user: dict = Depends(get_current_user)):
    """Soft-delete a deal and its activities."""
    with engine.begin() as conn:
        deal = (
            conn.execute(
                select(TABLE).where(TABLE.c.id == deal_id, TABLE.c.deleted_at.is_(None))
            )
            .mappings()
            .first()
        )
        if deal is None:
            raise _not_found("Deal")
        now = datetime.now()
        attribution = {"updated_by_id": user["id"]}
        # Soft-delete the deal's activities first.
        conn.execute(
            update(_ACTIVITIES)
            .where(
                _ACTIVITIES.c.deal_id == deal_id,
                _ACTIVITIES.c.deleted_at.is_(None),
            )
            .values(deleted_at=now, updated_at=now, **attribution)
        )
        # Soft-delete the deal.
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == deal_id)
            .values(deleted_at=now, updated_at=now, **attribution)
        )
        audit_module.audit_remove(
            conn,
            user["id"],
            "deal",
            deal_id,
            {
                k: dict(deal).get(k)
                for k in (
                    "name",
                    "organization_id",
                    "contact_id",
                    "stage",
                    "currency",
                    "value_cents",
                    "probability",
                    "expected_close_date",
                    "actual_close_date",
                )
            },
        )
        deal = (
            conn.execute(select(TABLE).where(TABLE.c.id == deal_id)).mappings().first()
        )
        if deal is None:
            raise _not_found("Deal")
    return {"deal": attributed(deal)}
