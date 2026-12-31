"""Read-only audit log API."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select

from backend.api import audit as audit_module
from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/audit-log",
    tags=["audit-log"],
    dependencies=[Depends(get_current_user)],
)

TABLE = models.audit_log


@router.get("")
def list_audit_entries(
    entity_type: str | None = Query(default=None),
    entity_ref: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=20, ge=1, le=100),
):
    query = select(TABLE)
    if entity_type:
        query = query.where(TABLE.c.entity_type == entity_type)
    if entity_ref:
        query = query.where(TABLE.c.entity_ref == str(entity_ref))
    with engine.connect() as conn:
        total = conn.execute(
            select(func.count()).select_from(query.subquery())
        ).scalar_one()
        rows = (
            conn.execute(
                query.order_by(TABLE.c.created_at.desc(), TABLE.c.id.desc())
                .offset((page - 1) * per_page)
                .limit(per_page)
            )
            .mappings()
            .all()
        )
    email_map = audit_module.actor_email_map(rows)
    entries = [audit_module.serialize_entry(dict(r), email_map) for r in rows]
    return {"entries": entries, "total": total, "page": page, "per_page": per_page}


@router.get("/{entry_id}/bank-details")
def reveal_bank_details(entry_id: int):
    with engine.connect() as conn:
        row = (
            conn.execute(select(TABLE).where(TABLE.c.id == entry_id)).mappings().first()
        )
    if row is None:
        raise HTTPException(
            status_code=404,
            detail={
                "error": "Audit entry not found",
                "fix": "Check the ID and try again.",
            },
        )
    if row["field"] != "bank_details":
        raise HTTPException(
            status_code=400,
            detail={
                "error": "This audit entry is not a bank-details entry.",
                "fix": "Only bank-details entries can be revealed this way.",
            },
        )
    return {
        "id": row["id"],
        "previous_value": row["previous_value"],
        "new_value": row["new_value"],
    }
