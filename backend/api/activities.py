"""Activities API router.

GET/POST list (optionally ``?contact_id=`` / ``?deal_id=``), GET/PATCH/DELETE
one. Exactly one of ``contact_id``/``deal_id`` is set per activity
(application-level constraint). All deletes are soft. Error responses include
a fix/next step.
"""

from datetime import date, datetime

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select, update

from backend.database import engine
from backend import models

router = APIRouter(prefix="/activities", tags=["activities"])

TABLE = models.activities
_TYPES = ("note", "call", "email")
_UPDATABLE_FIELDS = ("type", "description", "happened_at", "follow_up_date", "done")


def _parse_date(value):
    if value is None:
        return None
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value))


def _parse_datetime(value):
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    return datetime.fromisoformat(str(value))


def _not_found(item_type: str = "Activity") -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"{item_type} not found",
            "fix": "Check the ID and try again, or view the recycle bin to restore it.",
        },
    )


@router.get("")
def list_activities(
    contact_id: int | None = Query(default=None),
    deal_id: int | None = Query(default=None),
):
    query = select(TABLE).where(TABLE.c.deleted_at.is_(None))
    if contact_id is not None:
        query = query.where(TABLE.c.contact_id == contact_id)
    if deal_id is not None:
        query = query.where(TABLE.c.deal_id == deal_id)
    query = query.order_by(TABLE.c.happened_at.desc(), TABLE.c.created_at.desc())
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return [dict(row) for row in rows]


@router.post("", status_code=201)
def create_activity(payload: dict):
    payload = payload or {}
    contact_id = payload.get("contact_id")
    deal_id = payload.get("deal_id")

    # Exactly one of contact_id/deal_id must be set (application-level).
    if (contact_id is None) == (deal_id is None):
        raise HTTPException(
            status_code=400,
            detail={
                "error": "An activity must relate to exactly one contact or deal",
                "fix": "Provide either contact_id or deal_id, not both.",
            },
        )

    type_ = payload.get("type", "note")
    if type_ not in _TYPES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Invalid type '{type_}'",
                "fix": f"Use one of: {', '.join(_TYPES)}.",
            },
        )
    description = payload.get("description")
    if not description:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "Description is required",
                "fix": "Provide a 'description' field and try again.",
            },
        )
    now = datetime.now()
    values = {
        "contact_id": contact_id,
        "deal_id": deal_id,
        "type": type_,
        "description": description,
        "happened_at": _parse_datetime(payload.get("happened_at", now)),
        "follow_up_date": _parse_date(payload.get("follow_up_date")),
        "done": bool(payload.get("done", False)),
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        result = conn.execute(TABLE.insert().values(**values))
        pk = result.inserted_primary_key
        if pk is None:
            raise _not_found("Activity")
        activity_id = pk[0]
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == activity_id))
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Activity")
    return dict(row)


@router.get("/{activity_id}")
def get_activity(activity_id: int):
    with engine.connect() as conn:
        row = (
            conn.execute(
                select(TABLE).where(
                    TABLE.c.id == activity_id, TABLE.c.deleted_at.is_(None)
                )
            )
            .mappings()
            .first()
        )
    if row is None:
        raise _not_found("Activity")
    return dict(row)


@router.patch("/{activity_id}")
def update_activity(activity_id: int, payload: dict):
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
    if "type" in fields and fields["type"] not in _TYPES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Invalid type '{fields['type']}'",
                "fix": f"Use one of: {', '.join(_TYPES)}.",
            },
        )
    if "done" in fields:
        fields["done"] = bool(fields["done"])
    if "happened_at" in fields:
        fields["happened_at"] = _parse_datetime(fields["happened_at"])
    if "follow_up_date" in fields:
        fields["follow_up_date"] = _parse_date(fields["follow_up_date"])
    fields["updated_at"] = datetime.now()
    with engine.begin() as conn:
        result = conn.execute(
            update(TABLE)
            .where(TABLE.c.id == activity_id, TABLE.c.deleted_at.is_(None))
            .values(**fields)
        )
        if result.rowcount == 0:
            raise _not_found("Activity")
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == activity_id))
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Activity")
    return dict(row)


@router.delete("/{activity_id}")
def delete_activity(activity_id: int):
    """Soft-delete an activity."""
    with engine.begin() as conn:
        row = (
            conn.execute(
                select(TABLE).where(
                    TABLE.c.id == activity_id, TABLE.c.deleted_at.is_(None)
                )
            )
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Activity")
        now = datetime.now()
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == activity_id)
            .values(deleted_at=now, updated_at=now)
        )
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == activity_id))
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Activity")
    return {"activity": dict(row)}
