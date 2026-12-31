"""Recycle bin API router.

GET soft-deleted organizations, contacts and deals. POST restore (an
organization restore restores its linked contacts, deals and activities).
DELETE purge (hard-remove).

Activities do not appear in the recycle bin and cannot be restored or purged
individually: they are soft-deleted and restored together with their contact
or deal.

Purge mirrors delete: an organization purge also hard-removes its linked
contacts, deals and their activities; a deal purge also hard-removes its
activities; a contact purge nulls the contact references on deals and
activities. Purge is a plain delete cascade: since restore and purge only
operate on soft-deleted records, and delete is gated so only orphan records
reach the recycle bin, there are no 409 guards at purge time — purging simply
removes the record (and its owned children).
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update, delete

from backend.api import audit as audit_module
from backend.api.currencies import organization_currencies as _org_currencies
from backend.auth import get_current_user
from backend.database import engine
from backend import models
from backend.api.deals import reindex_stage_positions
from backend.api.organizations import serialize_organizations

router = APIRouter(
    prefix="/recycle-bin",
    tags=["recycle-bin"],
    dependencies=[Depends(get_current_user)],
)

TABLES = (
    models.organizations,
    models.contacts,
    models.deals,
    models.activities,
)


_RESTORABLE = {
    "organizations": models.organizations,
    "contacts": models.contacts,
    "deals": models.deals,
}


def _table_for(type_: str):
    table = _RESTORABLE.get(type_)
    if table is None:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Unknown record type '{type_}'",
                "fix": f"Use one of: {', '.join(_RESTORABLE)}.",
            },
        )
    return table


def _not_found(type_: str) -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"No soft-deleted {type_} record found",
            "fix": "Check the type and ID, or confirm the record is in the bin.",
        },
    )


def _conflict(error: str, fix: str) -> HTTPException:
    return HTTPException(status_code=409, detail={"error": error, "fix": fix})


def _require_active_org(conn, org_id: int) -> None:
    """Refuse with 409 if the organization is soft-deleted or missing.

    A contact or deal can only be restored when its organization is active;
    restoring it into a soft-deleted organization would leave it orphaned.
    """
    org = (
        conn.execute(
            select(models.organizations).where(models.organizations.c.id == org_id)
        )
        .mappings()
        .first()
    )
    if org is None or org["deleted_at"] is not None:
        raise _conflict(
            "Cannot restore this record: its organization is not active.",
            "Restore the organization first, then restore this record.",
        )


@router.get("")
def get_recycle_bin():
    result = {}
    with engine.connect() as conn:
        # Activities do not appear in the recycle bin: they are restored with
        # their contact or deal, never individually.
        for table in (models.organizations, models.contacts, models.deals):
            rows = (
                conn.execute(
                    select(table)
                    .where(table.c.deleted_at.is_not(None))
                    .order_by(table.c.deleted_at.desc())
                )
                .mappings()
                .all()
            )
            result[table.name] = [dict(row) for row in rows]
        result["organizations"] = serialize_organizations(
            result["organizations"], conn=conn
        )
    return result


@router.post("/{type_}/{record_id}/restore")
def restore_record(type_: str, record_id: int, user: dict = Depends(get_current_user)):
    """Restore a soft-deleted record.

    Only organizations, contacts and deals can be restored. Activities are
    restored together with their contact or deal, never individually.

    A deal or contact can only be restored when its organization is active
    (not soft-deleted); otherwise the restore is refused with a 409.
    """
    if type_ == "activities":
        raise HTTPException(
            status_code=400,
            detail={
                "error": "Activities cannot be restored individually",
                "fix": "Activities are restored with their contact or deal.",
            },
        )
    table = _table_for(type_)
    now = datetime.now()
    with engine.begin() as conn:
        row = (
            conn.execute(
                select(table).where(
                    table.c.id == record_id, table.c.deleted_at.is_not(None)
                )
            )
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found(type_)

        # Restored deals rejoin their stage column at the end (positions are a
        # dense 1..N sequence per stage); collect them per stage to reindex.
        restored_deal_stages: dict[str, list[int]] = {}

        if table is models.organizations:
            # Restore linked contacts, then their activities, then deals and
            # their activities, in dependency order.
            contacts = (
                conn.execute(
                    select(models.contacts).where(
                        models.contacts.c.organization_id == record_id,
                        models.contacts.c.deleted_at.is_not(None),
                    )
                )
                .mappings()
                .all()
            )
            contact_ids = [c["id"] for c in contacts]
            if contact_ids:
                conn.execute(
                    update(models.contacts)
                    .where(models.contacts.c.id.in_(contact_ids))
                    .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
                )
                conn.execute(
                    update(models.activities)
                    .where(
                        models.activities.c.contact_id.in_(contact_ids),
                        models.activities.c.deleted_at.is_not(None),
                    )
                    .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
                )

            deals = (
                conn.execute(
                    select(models.deals).where(
                        models.deals.c.organization_id == record_id,
                        models.deals.c.deleted_at.is_not(None),
                    )
                )
                .mappings()
                .all()
            )
            deal_ids = [d["id"] for d in deals]
            if deal_ids:
                conn.execute(
                    update(models.deals)
                    .where(models.deals.c.id.in_(deal_ids))
                    .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
                )
                conn.execute(
                    update(models.activities)
                    .where(
                        models.activities.c.deal_id.in_(deal_ids),
                        models.activities.c.deleted_at.is_not(None),
                    )
                    .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
                )
                for d in deals:
                    restored_deal_stages.setdefault(d["stage"], []).append(d["id"])

        elif table is models.contacts:
            org_id = row["organization_id"]
            _require_active_org(conn, org_id)
            # Restore the contact and its soft-deleted activities.
            conn.execute(
                update(models.activities)
                .where(
                    models.activities.c.contact_id == record_id,
                    models.activities.c.deleted_at.is_not(None),
                )
                .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
            )

        elif table is models.deals:
            org_id = row["organization_id"]
            _require_active_org(conn, org_id)
            # Restore the deal and its soft-deleted activities.
            conn.execute(
                update(models.activities)
                .where(
                    models.activities.c.deal_id == record_id,
                    models.activities.c.deleted_at.is_not(None),
                )
                .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
            )
            restored_deal_stages.setdefault(row["stage"], []).append(record_id)

        conn.execute(
            update(table)
            .where(table.c.id == record_id)
            .values(deleted_at=None, updated_at=now, updated_by_id=user["id"])
        )

        # Restored deals rejoin the board at the end of their stage column, so
        # the column stays a dense 1..N sequence and the order survives refresh.
        for stage, restored_ids in restored_deal_stages.items():
            reindex_stage_positions(
                conn, stage, now, append_ids=tuple(sorted(restored_ids))
            )

        if table is models.organizations:
            audit_module.audit_restore(
                conn,
                user["id"],
                "organization",
                record_id,
                {
                    **{
                        k: dict(row).get(k)
                        for k in (
                            "name",
                            "website",
                            "industry",
                            "notes",
                            "business_address",
                            "bank_details",
                        )
                    },
                    "currencies": _org_currencies(conn, record_id),
                },
            )
            for c in contacts:
                audit_module.audit_restore(
                    conn,
                    user["id"],
                    "contact",
                    c["id"],
                    {
                        k: dict(c).get(k)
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
            for d in deals:
                audit_module.audit_restore(
                    conn,
                    user["id"],
                    "deal",
                    d["id"],
                    {
                        k: dict(d).get(k)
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
        elif table is models.contacts:
            audit_module.audit_restore(
                conn,
                user["id"],
                "contact",
                record_id,
                {
                    k: dict(row).get(k)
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
        elif table is models.deals:
            audit_module.audit_restore(
                conn,
                user["id"],
                "deal",
                record_id,
                {
                    k: dict(row).get(k)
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

    return {"restored": type_, "id": record_id}


def _purge_organization(conn, org_id: int) -> None:
    """Hard-remove an organization and its whole family, child-first.

    Purge is a plain delete cascade: the organization's activities, deals and
    contacts are hard-removed (child-first so the SQLite foreign keys, which
    use ON DELETE NO ACTION, are satisfied), then the organization itself.
    Since only soft-deleted records can reach the recycle bin and delete is
    gated so only orphan records get there, there are no 409 guards here —
    purging simply removes everything that belongs to the organization.
    """
    contact_ids = [
        row
        for row in conn.execute(
            select(models.contacts.c.id).where(
                models.contacts.c.organization_id == org_id
            )
        ).scalars()
    ]
    deal_ids = [
        row
        for row in conn.execute(
            select(models.deals.c.id).where(models.deals.c.organization_id == org_id)
        ).scalars()
    ]
    audit_module.delete_entries_for_ids(conn, "contact", contact_ids)
    audit_module.delete_entries_for_ids(conn, "deal", deal_ids)
    audit_module.delete_entries_for(conn, "organization", org_id)
    # Activities first (they reference contacts and deals).
    if contact_ids:
        conn.execute(
            delete(models.activities).where(
                models.activities.c.contact_id.in_(contact_ids)
            )
        )
    if deal_ids:
        conn.execute(
            delete(models.activities).where(models.activities.c.deal_id.in_(deal_ids))
        )
    # Null the main-contact reference on every deal (of any organization) that
    # lists a purged contact, so removing the contacts cannot violate the
    # deals.contact_id foreign key. Those deals survive, mirroring the fact
    # that removing a contact does not delete its deals.
    if contact_ids:
        conn.execute(
            update(models.deals)
            .where(models.deals.c.contact_id.in_(contact_ids))
            .values(contact_id=None)
        )
    # Deals (they reference contacts and the org), then contacts (they
    # reference the org), then the org — child-first so the FK constraints are
    # satisfied.
    if deal_ids:
        conn.execute(delete(models.deals).where(models.deals.c.id.in_(deal_ids)))
    if contact_ids:
        conn.execute(
            delete(models.contacts).where(models.contacts.c.id.in_(contact_ids))
        )
    conn.execute(
        delete(models.organization_currencies).where(
            models.organization_currencies.c.organization_id == org_id
        )
    )
    conn.execute(
        delete(models.organizations).where(models.organizations.c.id == org_id)
    )


def _purge_contact(conn, contact_id: int) -> None:
    """Hard-remove a contact, nulling references so nothing dangles.

    Purge is a plain delete cascade: the contact's reference is nulled on the
    deals and activities that list it (those records survive), then the
    contact itself is hard-removed. Since delete is gated so only orphan
    contacts (no active deal listing them as main contact) reach the recycle
    bin, there are no 409 guards here — purging simply removes the contact.
    """
    audit_module.delete_entries_for(conn, "contact", contact_id)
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
    audit_module.delete_entries_for(conn, "deal", deal_id)
    conn.execute(
        delete(models.activities).where(models.activities.c.deal_id == deal_id)
    )
    conn.execute(delete(models.deals).where(models.deals.c.id == deal_id))


@router.delete("/{type_}/{record_id}/purge")
def purge_record(type_: str, record_id: int):
    """Hard-remove a soft-deleted record.

    Only organizations, contacts and deals can be purged. Activities cannot
    be purged individually: they are removed when their contact or deal is
    purged. Purge only operates on soft-deleted records; calling it on an
    active record returns 404.
    """
    if type_ == "activities":
        raise HTTPException(
            status_code=400,
            detail={
                "error": "Activities cannot be purged individually",
                "fix": "Activities are removed when their contact or deal is purged.",
            },
        )
    table = _table_for(type_)
    with engine.begin() as conn:
        row = (
            conn.execute(
                select(table).where(
                    table.c.id == record_id, table.c.deleted_at.is_not(None)
                )
            )
            .mappings()
            .first()
        )
        if row is None:
            raise _not_found(type_)

        if table is models.organizations:
            _purge_organization(conn, record_id)
        elif table is models.contacts:
            _purge_contact(conn, record_id)
        elif table is models.deals:
            _purge_deal(conn, record_id)

    return {"purged": type_, "id": record_id}
