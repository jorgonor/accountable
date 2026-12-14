"""Recycle bin API router.

GET soft-deleted records. POST restore (an organization restore restores its
linked contacts, deals and activities). DELETE purge (hard-remove).

Purge mirrors delete: an organization purge also hard-removes its linked
contacts, deals and their activities; a deal purge also hard-removes its
activities; a contact purge nulls the contact references on deals and
activities. Purge of an organization or a contact is only allowed when the
records that would otherwise be orphaned are already soft-deleted (in the
recycle bin); otherwise the response is a 409 naming the entity type causing
the issue and the page to visit to remove it.
"""

from datetime import datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select, update, delete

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


def _conflict(error: str, fix: str) -> HTTPException:
    return HTTPException(status_code=409, detail={"error": error, "fix": fix})


def _plural(count: int, singular: str, plural: str) -> str:
    return singular if count == 1 else plural


def _count_active(conn, table, *conditions) -> int:
    query = select(func.count()).select_from(table)
    if conditions:
        query = query.where(*conditions)
    return conn.execute(query).scalar_one()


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


def _purge_organization(conn, org_id: int) -> None:
    """Hard-remove an organization and its whole family, child-first.

    Purge is only allowed when the organization's contacts and deals are all
    soft-deleted (in the recycle bin) — deleting an organization cascades, so
    that is the normal state. Active linked records block the purge with a
    message naming the entity type and the page to delete them from.
    """
    active_contacts = _count_active(
        conn,
        models.contacts,
        models.contacts.c.organization_id == org_id,
        models.contacts.c.deleted_at.is_(None),
    )
    if active_contacts:
        raise _conflict(
            f"Cannot purge this organization: it still has {active_contacts} active "
            f"{_plural(active_contacts, 'contact', 'contacts')}.",
            "Go to the Contacts page and delete them first so they are in the "
            "recycle bin too, then purge the organization.",
        )
    active_deals = _count_active(
        conn,
        models.deals,
        models.deals.c.organization_id == org_id,
        models.deals.c.deleted_at.is_(None),
    )
    if active_deals:
        raise _conflict(
            f"Cannot purge this organization: it still has {active_deals} active "
            f"{_plural(active_deals, 'deal', 'deals')}.",
            "Go to the Deals page and delete them first so they are in the "
            "recycle bin too, then purge the organization.",
        )

    contact_ids = [
        row
        for row in conn.execute(
            select(models.contacts.c.id).where(models.contacts.c.organization_id == org_id)
        ).scalars()
    ]
    deal_ids = [
        row
        for row in conn.execute(
            select(models.deals.c.id).where(models.deals.c.organization_id == org_id)
        ).scalars()
    ]
    # Activities first (they reference contacts and deals), then deals (they
    # reference contacts), then contacts (they reference the org), then the
    # org — child-first order so the FK constraints are satisfied.
    if contact_ids:
        conn.execute(
            delete(models.activities).where(models.activities.c.contact_id.in_(contact_ids))
        )
    if deal_ids:
        conn.execute(
            delete(models.activities).where(models.activities.c.deal_id.in_(deal_ids))
        )
    if deal_ids:
        conn.execute(delete(models.deals).where(models.deals.c.id.in_(deal_ids)))
    if contact_ids:
        conn.execute(delete(models.contacts).where(models.contacts.c.id.in_(contact_ids)))
    conn.execute(delete(models.organizations).where(models.organizations.c.id == org_id))


def _purge_contact(conn, contact_id: int) -> None:
    """Hard-remove a contact, nulling references so nothing dangles.

    Purge is only allowed when no active deal lists the contact as its main
    contact; active deals block the purge with a message naming the entity
    type and the page to delete them from. References on deals and activities
    are nulled (the records themselves survive), mirroring the fact that
    deleting a contact does not delete its deals or activities.
    """
    active_deals = _count_active(
        conn,
        models.deals,
        models.deals.c.contact_id == contact_id,
        models.deals.c.deleted_at.is_(None),
    )
    if active_deals:
        raise _conflict(
            f"Cannot purge this contact: it is still the main contact of "
            f"{active_deals} active {_plural(active_deals, 'deal', 'deals')}.",
            "Go to the Deals page and delete them first so they are in the "
            "recycle bin too, then purge the contact.",
        )
    now = datetime.now()
    conn.execute(
        update(models.deals)
        .where(models.deals.c.contact_id == contact_id)
        .values(contact_id=None, updated_at=now)
    )
    conn.execute(
        update(models.activities)
        .where(models.activities.c.contact_id == contact_id)
        .values(contact_id=None, updated_at=now)
    )
    conn.execute(delete(models.contacts).where(models.contacts.c.id == contact_id))


def _purge_deal(conn, deal_id: int) -> None:
    """Hard-remove a deal and its activities, mirroring deal deletion."""
    conn.execute(delete(models.activities).where(models.activities.c.deal_id == deal_id))
    conn.execute(delete(models.deals).where(models.deals.c.id == deal_id))


@router.delete("/{type_}/{record_id}/purge")
def purge_record(type_: str, record_id: int):
    """Hard-remove a soft-deleted record.

    Purge mirrors delete: an organization purge also hard-removes its linked
    contacts, deals and their activities; a deal purge also hard-removes its
    activities; a contact purge nulls the contact references on deals and
    activities. Purge of an organization or a contact is only allowed when the
    records that would otherwise be orphaned are already soft-deleted (in the
    recycle bin); otherwise the response is a 409 naming the entity type
    causing the issue and the page to visit to remove it.
    """
    table = _table_for(type_)
    with engine.begin() as conn:
        row = conn.execute(select(table).where(table.c.id == record_id)).mappings().first()
        if row is None:
            raise _not_found(type_)

        if table is models.organizations:
            _purge_organization(conn, record_id)
        elif table is models.contacts:
            _purge_contact(conn, record_id)
        elif table is models.deals:
            _purge_deal(conn, record_id)
        else:
            # Activities have no inbound references; nothing else to remove.
            conn.execute(delete(models.activities).where(models.activities.c.id == record_id))

    return {"purged": type_, "id": record_id}
