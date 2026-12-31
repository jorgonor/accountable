"""Contacts API router.

GET/POST list (supports ``?status=``, ``?search=``), GET/PATCH/DELETE one. All
deletes are soft. Error responses include a fix/next step.

Every route requires authentication (Supabase JWT, or the test auth fallback);
creates record ``created_by_id``/``updated_by_id`` and updates record
``updated_by_id`` from the authenticated user.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update

from backend.api import audit as audit_module
from backend.api.attribution import attributed, attributed_many
from backend.api.search import ilike_any
from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/contacts",
    tags=["contacts"],
    dependencies=[Depends(get_current_user)],
)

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


def _conflict(error: str, fix: str) -> HTTPException:
    return HTTPException(status_code=409, detail={"error": error, "fix": fix})


@router.get("")
def list_contacts(
    status: str | None = Query(default=None),
    search: str | None = Query(default=None),
):
    query = select(TABLE).where(TABLE.c.deleted_at.is_(None))
    if status is not None:
        query = query.where(TABLE.c.status == status)
    if search is not None and search.strip():
        query = query.where(ilike_any(search.strip(), [TABLE.c.name, TABLE.c.email]))
    query = query.order_by(TABLE.c.created_at.desc())
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return attributed_many(rows)


@router.post("", status_code=201)
def create_contact(payload: dict, user: dict = Depends(get_current_user)):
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
        "created_by_id": user["id"],
        "updated_by_id": user["id"],
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        result = conn.execute(TABLE.insert().values(**values))
        pk = result.inserted_primary_key
        if pk is None:
            raise _not_found("Contact")
        contact_id = pk[0]
        audit_module.audit_create(
            conn,
            user["id"],
            "contact",
            contact_id,
            {
                k: values.get(k)
                for k in (
                    "name",
                    "email",
                    "phone",
                    "job_title",
                    "status",
                    "organization_id",
                )
            },
        )
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == contact_id))
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Contact")
    return attributed(row)


@router.get("/{contact_id}")
def get_contact(contact_id: int):
    with engine.connect() as conn:
        row = (
            conn.execute(
                select(TABLE).where(
                    TABLE.c.id == contact_id, TABLE.c.deleted_at.is_(None)
                )
            )
            .mappings()
            .first()
        )
    if row is None:
        raise _not_found("Contact")
    return attributed(row)


@router.patch("/{contact_id}")
def update_contact(
    contact_id: int, payload: dict, user: dict = Depends(get_current_user)
):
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
    fields["updated_by_id"] = user["id"]
    fields["updated_at"] = datetime.now()
    with engine.begin() as conn:
        before = (
            conn.execute(
                select(TABLE).where(
                    TABLE.c.id == contact_id, TABLE.c.deleted_at.is_(None)
                )
            )
            .mappings()
            .first()
        )
        if before is None:
            raise _not_found("Contact")
        result = conn.execute(
            update(TABLE)
            .where(TABLE.c.id == contact_id, TABLE.c.deleted_at.is_(None))
            .values(**fields)
        )
        if result.rowcount == 0:
            raise _not_found("Contact")
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == contact_id))
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Contact")
        audit_module.audit_edit(
            conn,
            user["id"],
            "contact",
            contact_id,
            dict(before),
            dict(row),
            [k for k in fields if k not in ("updated_by_id", "updated_at")],
        )
    return attributed(row)


@router.delete("/{contact_id}")
def delete_contact(contact_id: int, user: dict = Depends(get_current_user)):
    """Soft-delete a contact.

    Refused with a 409 while an active deal lists this contact as its main
    contact: only orphan contacts (no active deal referencing them) may be
    soft-deleted and sent to the recycle bin.
    """
    with engine.begin() as conn:
        contact = (
            conn.execute(
                select(TABLE).where(
                    TABLE.c.id == contact_id, TABLE.c.deleted_at.is_(None)
                )
            )
            .mappings()
            .first()
        )
        if contact is None:
            raise _not_found("Contact")

        active_deals = conn.execute(
            select(func.count())
            .select_from(models.deals)
            .where(
                models.deals.c.contact_id == contact_id,
                models.deals.c.deleted_at.is_(None),
            )
        ).scalar_one()
        if active_deals:
            raise _conflict(
                f"Cannot delete this contact: it is still the main contact of "
                f"{active_deals} active deal(s).",
                "Delete those deals first (they go to the recycle bin too), "
                "then delete the contact.",
            )

        now = datetime.now()
        audit_module.audit_remove(
            conn,
            user["id"],
            "contact",
            contact_id,
            {
                k: dict(contact).get(k)
                for k in (
                    "name",
                    "email",
                    "phone",
                    "job_title",
                    "status",
                    "organization_id",
                )
            },
        )
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == contact_id)
            .values(
                deleted_at=now,
                updated_at=now,
                updated_by_id=user["id"],
            )
        )
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == contact_id))
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found("Contact")
    return {"contact": attributed(row)}
