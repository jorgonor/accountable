"""Contacts API router.

GET/POST list (supports ``?status=``), GET/PATCH/DELETE one. All deletes are
soft. Error responses include a fix/next step.
"""

from datetime import datetime

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select, update

from backend.database import engine
from backend import models

router = APIRouter(prefix="/contacts", tags=["contacts"])

TABLE = models.contacts
_UPDATABLE_FIELDS = ("name", "email", "phone", "job_title", "status", "organization_id")
_VALID_STATUSES = ("lead", "qualified", "customer")


def _not_found(item_type: str = "Contact") -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"{item_type} not found",
            "fix": "Check the ID and try again, or view the recycle bin to restore it.",
        },
    )


@router.get("")
def list_contacts(status: str | None = Query(default=None)):
    query = select(TABLE).where(TABLE.c.deleted_at.is_(None))
    if status is not None:
        query = query.where(TABLE.c.status == status)
    query = query.order_by(TABLE.c.created_at.desc())
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return [dict(row) for row in rows]


@router.post("", status_code=201)
def create_contact(payload: dict):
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
                "fix": "Provide the organization the contact belongs to.",
            },
        )
    status = payload.get("status", "lead")
    if status not in _VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Invalid status '{status}'",
                "fix": f"Use one of: {', '.join(_VALID_STATUSES)}.",
            },
        )
    now = datetime.now()
    values = {
        "organization_id": organization_id,
        "name": name,
        "email": payload.get("email"),
        "phone": payload.get("phone"),
        "job_title": payload.get("job_title"),
        "status": status,
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        result = conn.execute(TABLE.insert().values(**values))
        contact_id = result.inserted_primary_key[0]
        row = conn.execute(select(TABLE).where(TABLE.c.id == contact_id)).mappings().first()
    return dict(row)


@router.get("/{contact_id}")
def get_contact(contact_id: int):
    with engine.connect() as conn:
        row = conn.execute(
            select(TABLE).where(TABLE.c.id == contact_id, TABLE.c.deleted_at.is_(None))
        ).mappings().first()
    if row is None:
        raise _not_found("Contact")
    return dict(row)


@router.patch("/{contact_id}")
def update_contact(contact_id: int, payload: dict):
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
    if "status" in fields and fields["status"] not in _VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Invalid status '{fields['status']}'",
                "fix": f"Use one of: {', '.join(_VALID_STATUSES)}.",
            },
        )
    fields["updated_at"] = datetime.now()
    with engine.begin() as conn:
        result = conn.execute(
            update(TABLE)
            .where(TABLE.c.id == contact_id, TABLE.c.deleted_at.is_(None))
            .values(**fields)
        )
        if result.rowcount == 0:
            raise _not_found("Contact")
        row = conn.execute(select(TABLE).where(TABLE.c.id == contact_id)).mappings().first()
    return dict(row)


@router.delete("/{contact_id}")
def delete_contact(contact_id: int):
    """Soft-delete a contact."""
    with engine.begin() as conn:
        row = conn.execute(select(TABLE).where(TABLE.c.id == contact_id)).mappings().first()
        if row is None:
            raise _not_found("Contact")
        now = datetime.now()
        conn.execute(
            update(TABLE).where(TABLE.c.id == contact_id).values(deleted_at=now, updated_at=now)
        )
        row = conn.execute(select(TABLE).where(TABLE.c.id == contact_id)).mappings().first()
    return {"contact": dict(row)}
