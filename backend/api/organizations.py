"""Organizations API router.

GET/POST list, GET/PATCH/DELETE one. DELETE is a soft-delete plus an
application-level cascade. DELETE returns the affected linked records.
Organization payloads go through one shared masking serializer
(``serialize_organizations``): ``currencies`` on every payload, business
address in full, bank details masked to the last four characters. The full
bank value is returned only by GET /{id}/bank-details.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select, update

from backend.api import audit as audit_module
from backend.api.attribution import attributed_many
from backend.api.currencies import (
    FIXED_CURRENCIES,
    organization_currencies as _org_currencies,
)
from backend.api.search import ilike_any
from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/organizations",
    tags=["organizations"],
    dependencies=[Depends(get_current_user)],
)

TABLE = models.organizations
_UPDATABLE_FIELDS = (
    "name",
    "website",
    "industry",
    "notes",
    "business_address",
    "bank_details",
)
ORG_FIELDS = (
    "name",
    "website",
    "industry",
    "notes",
    "business_address",
    "bank_details",
)


def _not_found(item_type: str = "Organization") -> HTTPException:
    return HTTPException(
        status_code=404,
        detail={
            "error": f"{item_type} not found",
            "fix": "Check the ID and try again, or view the recycle bin to restore it.",
        },
    )


def serialize_organizations(rows, conn=None) -> list[dict]:
    """Shared serializer: attribution + currencies + masked bank details."""
    dicts = [dict(r) for r in rows]
    if not dicts:
        return []
    own_conn = conn is None
    currencies_by_org: dict[int, list[str]] = {}
    if own_conn:
        with engine.connect() as c:
            for d in dicts:
                currencies_by_org[d["id"]] = _org_currencies(c, d["id"])
    else:
        for d in dicts:
            currencies_by_org[d["id"]] = _org_currencies(conn, d["id"])
    results = attributed_many(dicts)
    for result in results:
        result["currencies"] = currencies_by_org.get(result["id"], ["USD"])
        result["bank_details"] = audit_module.mask_bank(result.get("bank_details"))
    return results


def serialize_organization(row, conn=None) -> dict:
    return serialize_organizations([row], conn=conn)[0]


def _validate_currencies(value, *, creating: bool = False) -> list[str]:
    if value is None:
        return ["USD"] if creating else []
    if not isinstance(value, list):
        raise HTTPException(
            status_code=422,
            detail={
                "error": "currencies must be a list.",
                "fix": f"Provide a list chosen from: {', '.join(FIXED_CURRENCIES)}.",
            },
        )
    unknown = [c for c in value if c not in FIXED_CURRENCIES]
    if unknown:
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Unknown currency '{unknown[0]}'.",
                "fix": f"Use only: {', '.join(FIXED_CURRENCIES)}.",
            },
        )
    deduped = [c for c in FIXED_CURRENCIES if c in value]
    if not deduped:
        raise HTTPException(
            status_code=409,
            detail={
                "error": "An organization must keep at least one currency.",
                "fix": "Tick at least one currency and try again.",
            },
        )
    return deduped


@router.get("")
def list_organizations(search: str | None = Query(default=None)):
    query = select(TABLE).where(TABLE.c.deleted_at.is_(None))
    if search is not None and search.strip():
        query = query.where(ilike_any(search.strip(), [TABLE.c.name]))
    query = query.order_by(TABLE.c.created_at.desc())
    with engine.connect() as conn:
        rows = conn.execute(query).mappings().all()
    return serialize_organizations(rows)


@router.post("", status_code=201)
def create_organization(payload: dict, user: dict = Depends(get_current_user)):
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
    currencies = _validate_currencies(payload.get("currencies"), creating=True)
    now = datetime.now()
    values = {
        "name": name,
        "website": payload.get("website"),
        "industry": payload.get("industry"),
        "notes": payload.get("notes"),
        "business_address": payload.get("business_address"),
        "bank_details": payload.get("bank_details"),
        "created_by_id": user["id"],
        "updated_by_id": user["id"],
        "created_at": now,
        "updated_at": now,
    }
    with engine.begin() as conn:
        result = conn.execute(TABLE.insert().values(**values))
        pk = result.inserted_primary_key
        if pk is None:
            raise _not_found("Organization")
        org_id = pk[0]
        for currency in currencies:
            conn.execute(
                models.organization_currencies.insert().values(
                    organization_id=org_id, currency=currency
                )
            )
        audit_module.audit_create(
            conn,
            user["id"],
            "organization",
            org_id,
            {**{k: values[k] for k in ORG_FIELDS}, "currencies": currencies},
        )
        row = conn.execute(select(TABLE).where(TABLE.c.id == org_id)).mappings().first()
        if row is None:
            raise _not_found("Organization")
    return serialize_organization(row)


@router.get("/{org_id}/bank-details")
def reveal_bank_details(org_id: int):
    with engine.connect() as conn:
        row = (
            conn.execute(
                select(TABLE.c.id, TABLE.c.bank_details).where(
                    TABLE.c.id == org_id, TABLE.c.deleted_at.is_(None)
                )
            )
            .mappings()
            .first()
        )
    if row is None:
        raise _not_found("Organization")
    return {"id": row["id"], "bank_details": row["bank_details"]}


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
    return serialize_organization(row)


@router.patch("/{org_id}")
def update_organization(
    org_id: int, payload: dict, user: dict = Depends(get_current_user)
):
    payload = payload or {}
    fields = {key: payload[key] for key in _UPDATABLE_FIELDS if key in payload}
    has_currencies = "currencies" in payload
    if not fields and not has_currencies:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "No updatable fields provided",
                "fix": "Provide an updatable field such as name or currencies.",
            },
        )
    new_currencies = (
        _validate_currencies(payload.get("currencies")) if has_currencies else None
    )
    now = datetime.now()
    with engine.begin() as conn:
        before = (
            conn.execute(
                select(TABLE).where(TABLE.c.id == org_id, TABLE.c.deleted_at.is_(None))
            )
            .mappings()
            .first()
        )
        if before is None:
            raise _not_found("Organization")
        before = dict(before)
        before_currencies = _org_currencies(conn, org_id) or ["USD"]
        if has_currencies:
            assert new_currencies is not None
            removed = [c for c in before_currencies if c not in new_currencies]
            for currency in removed:
                # Deliberate exception: include soft-deleted deals.
                blocking = (
                    conn.execute(
                        select(models.deals.c.id).where(
                            models.deals.c.organization_id == org_id,
                            models.deals.c.currency == currency,
                        )
                    )
                    .scalars()
                    .all()
                )
                if blocking:
                    raise HTTPException(
                        status_code=409,
                        detail={
                            "error": f"Cannot unlink {currency}: deals exist.",
                            "fix": f"Purge those {currency} deals first.",
                            # or keep the currency ticked.
                        },
                    )
        update_values = {**fields, "updated_by_id": user["id"], "updated_at": now}
        result = conn.execute(
            update(TABLE)
            .where(TABLE.c.id == org_id, TABLE.c.deleted_at.is_(None))
            .values(**update_values)
        )
        if result.rowcount == 0:
            raise _not_found("Organization")
        if (
            has_currencies
            and new_currencies is not None
            and new_currencies != before_currencies
        ):
            conn.execute(
                delete(models.organization_currencies).where(
                    models.organization_currencies.c.organization_id == org_id
                )
            )
            for currency in new_currencies:
                conn.execute(
                    models.organization_currencies.insert().values(
                        organization_id=org_id, currency=currency
                    )
                )
        row = conn.execute(select(TABLE).where(TABLE.c.id == org_id)).mappings().first()
        if row is None:
            raise _not_found("Organization")
        audit_fields = list(fields.keys())
        audit_module.audit_edit(
            conn, user["id"], "organization", org_id, before, dict(row), audit_fields
        )
        if has_currencies:
            assert new_currencies is not None
            audit_module.audit_edit(
                conn,
                user["id"],
                "organization",
                org_id,
                {"currencies": before_currencies},
                {"currencies": new_currencies},
                ["currencies"],
            )
    return serialize_organization(row)


@router.delete("/{org_id}")
def delete_organization(org_id: int, user: dict = Depends(get_current_user)):
    """Soft-delete the organization and cascade to contacts, deals and activities."""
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
        org = dict(org)
        org_currencies = _org_currencies(conn, org_id)
        now = datetime.now()
        attribution = {"updated_by_id": user["id"]}
        conn.execute(
            update(TABLE)
            .where(TABLE.c.id == org_id)
            .values(deleted_at=now, updated_at=now, **attribution)
        )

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
        contacts = [dict(c) for c in contacts]
        contact_ids = [c["id"] for c in contacts]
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
        deals = [dict(d) for d in deals]
        deal_ids = [d["id"] for d in deals]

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
            affected_activities.extend([dict(r) for r in rows])
            conn.execute(
                update(models.activities)
                .where(
                    models.activities.c.contact_id.in_(contact_ids),
                    models.activities.c.deleted_at.is_(None),
                )
                .values(deleted_at=now, updated_at=now, **attribution)
            )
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
            affected_activities.extend([dict(r) for r in rows])
            conn.execute(
                update(models.activities)
                .where(
                    models.activities.c.deal_id.in_(deal_ids),
                    models.activities.c.deleted_at.is_(None),
                )
                .values(deleted_at=now, updated_at=now, **attribution)
            )
        if deal_ids:
            conn.execute(
                update(models.deals)
                .where(
                    models.deals.c.id.in_(deal_ids), models.deals.c.deleted_at.is_(None)
                )
                .values(deleted_at=now, updated_at=now, **attribution)
            )
        if contact_ids:
            conn.execute(
                update(models.contacts)
                .where(
                    models.contacts.c.id.in_(contact_ids),
                    models.contacts.c.deleted_at.is_(None),
                )
                .values(deleted_at=now, updated_at=now, **attribution)
            )

        # Audit: remove entries for org, contacts, deals.
        audit_module.audit_remove(
            conn,
            user["id"],
            "organization",
            org_id,
            {**{k: org.get(k) for k in ORG_FIELDS}, "currencies": org_currencies},
        )
        for c in contacts:
            audit_module.audit_remove(
                conn,
                user["id"],
                "contact",
                c["id"],
                {
                    k: c.get(k)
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
            audit_module.audit_remove(
                conn,
                user["id"],
                "deal",
                d["id"],
                {
                    k: d.get(k)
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

        org = conn.execute(select(TABLE).where(TABLE.c.id == org_id)).mappings().first()
        if org is None:
            raise _not_found("Organization")

    return {
        "organization": serialize_organization(org),
        "contacts": attributed_many(contacts),
        "deals": attributed_many(deals),
        "activities": attributed_many(affected_activities),
    }
