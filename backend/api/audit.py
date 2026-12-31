"""Audit-log writer and serializer.

One entry per changed field. Values are stored in full as stable display
text; bank details are masked only on serialization. Writes happen in the
same transaction as the mutation.
"""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import delete, select

from backend import models

BANK_FIELD = "bank_details"


def mask_bank(value):
    if value is None or value == "":
        return value
    text = str(value)
    if len(text) <= 4:
        return "••••"
    return "•••• " + text[-4:]


def mask_value(field, value):
    if field == BANK_FIELD:
        return mask_bank(value)
    return value


def text_value(field, value):
    """Stable text form for a field value (None stays None for add/remove sides)."""
    if value is None:
        return None
    if isinstance(value, (list, tuple)):
        return ", ".join(str(v) for v in value)
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return format(value.normalize(), "f")
    if isinstance(value, float):
        return format(Decimal(str(value)).normalize(), "f")
    return str(value)


def _is_empty(value) -> bool:
    return value is None or (isinstance(value, str) and value == "")


def write_entry(
    conn, actor_id, entity_type, entity_ref, action, field, previous, new
) -> None:
    conn.execute(
        models.audit_log.insert().values(
            entity_type=entity_type,
            entity_ref=str(entity_ref),
            action=action,
            field=field,
            previous_value=text_value(field, previous),
            new_value=text_value(field, new),
            actor_id=actor_id,
        )
    )


def audit_create(conn, actor_id, entity_type, entity_ref, fields: dict) -> None:
    for field, value in fields.items():
        if _is_empty(value):
            continue
        write_entry(conn, actor_id, entity_type, entity_ref, "add", field, None, value)


def audit_edit(
    conn, actor_id, entity_type, entity_ref, before: dict, after: dict, fields
) -> None:
    for field in fields:
        if field not in after:
            continue
        prev = before.get(field)
        new = after[field]
        if prev == new:
            continue
        write_entry(conn, actor_id, entity_type, entity_ref, "edit", field, prev, new)


def audit_remove(conn, actor_id, entity_type, entity_ref, fields: dict) -> None:
    for field, value in fields.items():
        if _is_empty(value):
            continue
        write_entry(
            conn, actor_id, entity_type, entity_ref, "remove", field, value, None
        )


def audit_restore(conn, actor_id, entity_type, entity_ref, fields: dict) -> None:
    audit_create(conn, actor_id, entity_type, entity_ref, fields)


def serialize_entry(row, email_map: dict | None = None) -> dict:
    result = dict(row)
    field = result.get("field")
    result["previous_value"] = mask_value(field, result.get("previous_value"))
    result["new_value"] = mask_value(field, result.get("new_value"))
    actor_id = result.get("actor_id")
    result["actor_email"] = (email_map or {}).get(actor_id)
    return result


def actor_email_map(rows) -> dict:
    ids = {r.get("actor_id") for r in rows if r.get("actor_id") is not None}
    if not ids:
        return {}
    from backend.database import engine

    with engine.connect() as conn:
        users = (
            conn.execute(
                select(models.users.c.id, models.users.c.email).where(
                    models.users.c.id.in_(ids)
                )
            )
            .mappings()
            .all()
        )
    return {u["id"]: u["email"] for u in users}


def delete_entries_for(conn, entity_type, entity_ref) -> None:
    conn.execute(
        delete(models.audit_log).where(
            models.audit_log.c.entity_type == entity_type,
            models.audit_log.c.entity_ref == str(entity_ref),
        )
    )


def delete_entries_for_ids(conn, entity_type, entity_refs) -> None:
    refs = [str(r) for r in entity_refs]
    if refs:
        conn.execute(
            delete(models.audit_log).where(
                models.audit_log.c.entity_type == entity_type,
                models.audit_log.c.entity_ref.in_(refs),
            )
        )
