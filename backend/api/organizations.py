"""Organizations API router.

GET/POST list, GET/PATCH/DELETE one. DELETE is a soft-delete plus an
application-level cascade to the organization's contacts, deals and their
activities. DELETE returns the affected linked records so the frontend can
confirm. Error responses include a fix/next step.
"""

from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import select, update

from backend.database import engine
from backend import models

router = APIRouter(prefix="/organizations", tags=["organizations"])

TABLE = models.organizations
_UPDATABLE_FIELDS = ("name", "website", "industry", "notes")


def _not_found(item_type: str = "Organization") -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"{item_type} not found",
            "fix": "Check the ID and try again, or view the recycle bin to restore it.",
        },
    )


@router.get("")
def list_organizations():
    query = (
        select(TABLE)
        .where(TABLE.c.deleted_at.is_(None))
        .order_by(TABLE.c.created_at.desc())
    )
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return [dict(row) for row in rows]


@router.post("", status_code=201)
def create_organization(payload: dict):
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
    now = datetime.now()
    values = {
        "name": name,
        "website": payload.get("website"),
        "industry": payload.get("industry"),
        "notes": payload.get("notes"),
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        result = conn.execute(TABLE.insert().values(**values))
        pk = result.inserted_primary_key
        if pk is None:
            raise _not_found("Organization")
        org_id = pk[0]
        row = conn.execute(select(TABLE).where(TABLE.c.id == org_id)).mappings().first()
        if row is None:
            raise _not_found("Organization")
    return dict(row)


@router.get("/{org_id}")
def get_organization(org_id: int):
    with engine.connect() as conn:
        row = (
            conn.execute(
                select(TABLE).where(TABLE.c.id == org_id, TABLE.c.deleted_at.is_(None))
            )
            .mappings()
            .first()
        )
    if row is None:
        raise _not_found("Organization")
    return dict(row)


@router.patch("/{org_id}")
def update_organization(org_id: int, payload: dict):
    payload = payload or {}
    fields = {key: payload[key] for key in _UPDATABLE_FIELDS if key in payload}
    if not fields:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "No updatable fields provided",
                "fix": "Provide at least one of: name, website, industry, notes.",
            },
        )
    fields["updated_at"] = datetime.now()
    with engine.begin() as conn:
        result = conn.execute(
            update(TABLE)
            .where(TABLE.c.id == org_id, TABLE.c.deleted_at.is_(None))
            .values(**fields)
        )
        if result.rowcount == 0:
            raise _not_found("Organization")
        row = conn.execute(select(TABLE).where(TABLE.c.id == org_id)).mappings().first()
        if row is None:
            raise _not_found("Organization")
    return dict(row)


@router.delete("/{org_id}")
def delete_organization(org_id: int):
    """Soft-delete the organization and cascade to contacts, deals and activities.

    Returns the affected linked records so the frontend can confirm.
    """
    with engine.begin() as conn:
        org = (
            conn.execute(
                select(TABLE).where(TABLE.c.id == org_id, TABLE.c.deleted_at.is_(None))
            )
            .mappings()
            .first()
        )
        if org is None:
            raise _not_found("Organization")

        now = datetime.now()

        # Soft-delete the organization itself.
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == org_id)
            .values(deleted_at=now, updated_at=now)
        )

        # Linked contacts (still active).
        contacts = (
            conn.execute(
                select(models.contacts).where(
                    models.contacts.c.organization_id == org_id,
                    models.contacts.c.deleted_at.is_(None),
                )
            )
            .mappings()
            .all()
        )
        contact_ids = [c["id"] for c in contacts]

        # Linked deals (still active).
        deals = (
            conn.execute(
                select(models.deals).where(
                    models.deals.c.organization_id == org_id,
                    models.deals.c.deleted_at.is_(None),
                )
            )
            .mappings()
            .all()
        )
        deal_ids = [d["id"] for d in deals]

        # Activities linked to those contacts.
        affected_activities = []
        if contact_ids:
            rows = (
                conn.execute(
                    select(models.activities).where(
                        models.activities.c.contact_id.in_(contact_ids),
                        models.activities.c.deleted_at.is_(None),
                    )
                )
                .mappings()
                .all()
            )
            affected_activities.extend(rows)
            conn.execute(
                update(models.activities)
                .where(
                    models.activities.c.contact_id.in_(contact_ids),
                    models.activities.c.deleted_at.is_(None),
                )
                .values(deleted_at=now, updated_at=now)
            )

        # Activities linked to those deals.
        if deal_ids:
            rows = (
                conn.execute(
                    select(models.activities).where(
                        models.activities.c.deal_id.in_(deal_ids),
                        models.activities.c.deleted_at.is_(None),
                    )
                )
                .mappings()
                .all()
            )
            affected_activities.extend(rows)
            conn.execute(
                update(models.activities)
                .where(
                    models.activities.c.deal_id.in_(deal_ids),
                    models.activities.c.deleted_at.is_(None),
                )
                .values(deleted_at=now, updated_at=now)
            )

        # Soft-delete the deals and contacts.
        if deal_ids:
            conn.execute(
                update(models.deals)
                .where(
                    models.deals.c.id.in_(deal_ids), models.deals.c.deleted_at.is_(None)
                )
                .values(deleted_at=now, updated_at=now)
            )
        if contact_ids:
            conn.execute(
                update(models.contacts)
                .where(
                    models.contacts.c.id.in_(contact_ids),
                    models.contacts.c.deleted_at.is_(None),
                )
                .values(deleted_at=now, updated_at=now)
            )

        # Refresh the organization to reflect the soft-delete just applied.
        org = conn.execute(select(TABLE).where(TABLE.c.id == org_id)).mappings().first()
        if org is None:
            raise _not_found("Organization")

    return {
        "organization": dict(org),
        "contacts": [dict(c) for c in contacts],
        "deals": [dict(d) for d in deals],
        "activities": [dict(a) for a in affected_activities],
    }
