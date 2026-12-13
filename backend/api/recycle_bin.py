"""Recycle bin API router.

GET soft-deleted records. POST restore (an organization restore restores its
linked contacts, deals and activities). DELETE purge (hard-remove).
"""

from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import select, update, delete

from backend.database import engine
from backend import models

router = APIRouter(prefix="/recycle-bin", tags=["recycle-bin"])

TABLES = (
    models.organizations,
    models.contacts,
    models.deals,
    models.activities,
)


def _table_for(type_: str):
    table = models.TABLES_BY_NAME.get(type_)
    if table is None:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Unknown record type '{type_}'",
                "fix": f"Use one of: {', '.join(models.TABLES_BY_NAME)}.",
            },
        )
    return table


def _not_found(type_: str) -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"No soft-deleted {type_} record found",
            "fix": "Check the type and ID, or confirm the record is in the recycle bin.",
        },
    )


@router.get("")
def get_recycle_bin():
    result = {}
    with engine.connect() as conn:
        for table in TABLES:
            rows = conn.execute(
                select(table).where(table.c.deleted_at.is_not(None)).order_by(table.c.deleted_at.desc())
            ).mappings().all()
            result[table.name] = [dict(row) for row in rows]
    return result


@router.post("/{type_}/{record_id}/restore")
def restore_record(type_: str, record_id: int):
    table = _table_for(type_)
    now = datetime.now()
    with engine.begin() as conn:
        row = conn.execute(select(table).where(table.c.id == record_id)).mappings().first()
        if row is None:
            raise _not_found(type_)

        if table is models.organizations:
            # Restore linked contacts, then their activities, then deals and
            # their activities, in dependency order.
            contacts = conn.execute(
                select(models.contacts).where(
                    models.contacts.c.organization_id == record_id,
                    models.contacts.c.deleted_at.is_not(None),
                )
            ).mappings().all()
            contact_ids = [c["id"] for c in contacts]
            if contact_ids:
                conn.execute(
                    update(models.contacts)
                    .where(models.contacts.c.id.in_(contact_ids))
                    .values(deleted_at=None, updated_at=now)
                )
                conn.execute(
                    update(models.activities)
                    .where(
                        models.activities.c.contact_id.in_(contact_ids),
                        models.activities.c.deleted_at.is_not(None),
                    )
                    .values(deleted_at=None, updated_at=now)
                )

            deals = conn.execute(
                select(models.deals).where(
                    models.deals.c.organization_id == record_id,
                    models.deals.c.deleted_at.is_not(None),
                )
            ).mappings().all()
            deal_ids = [d["id"] for d in deals]
            if deal_ids:
                conn.execute(
                    update(models.deals)
                    .where(models.deals.c.id.in_(deal_ids))
                    .values(deleted_at=None, updated_at=now)
                )
                conn.execute(
                    update(models.activities)
                    .where(
                        models.activities.c.deal_id.in_(deal_ids),
                        models.activities.c.deleted_at.is_not(None),
                    )
                    .values(deleted_at=None, updated_at=now)
                )

        conn.execute(
            update(table).where(table.c.id == record_id).values(deleted_at=None, updated_at=now)
        )

    return {"restored": type_, "id": record_id}


@router.delete("/{type_}/{record_id}/purge")
def purge_record(type_: str, record_id: int):
    """Hard-remove a soft-deleted record."""
    table = _table_for(type_)
    with engine.begin() as conn:
        row = conn.execute(select(table).where(table.c.id == record_id)).mappings().first()
        if row is None:
            raise _not_found(type_)
        conn.execute(delete(table).where(table.c.id == record_id))
    return {"purged": type_, "id": record_id}
