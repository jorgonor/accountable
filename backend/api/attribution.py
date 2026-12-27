"""User attribution display helpers.

Record rows carry ``created_by_id``/``updated_by_id``; the UI identifies
users by email (the local ``users`` table stores no other name), so payloads
also carry ``created_by_email``/``updated_by_email`` resolved from those ids.
Resolution is one ``users`` query per request (an id-to-email map built from
every row being returned), never a query per row. Attribution always comes
from the authenticated user recorded on the row, never from a request.
"""

from sqlalchemy import select

from backend.database import engine
from backend import models


def _attribution_ids(rows) -> set[int]:
    ids: set[int] = set()
    for row in rows:
        for key in ("created_by_id", "updated_by_id"):
            value = row.get(key) if hasattr(row, "get") else None
            if value is not None:
                ids.add(value)
    return ids


def email_map_for(rows) -> dict[int, str]:
    """Map every user id referenced by ``rows`` to its email (one query)."""
    ids = _attribution_ids(rows)
    if not ids:
        return {}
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
    return {user["id"]: user["email"] for user in users}


def attributed(row, email_map: dict[int, str] | None = None) -> dict:
    """One record dict plus its creator/updater emails (``None`` if legacy)."""
    result = dict(row)
    if email_map is None:
        email_map = email_map_for([result])
    result["created_by_email"] = email_map.get(result.get("created_by_id"))
    result["updated_by_email"] = email_map.get(result.get("updated_by_id"))
    return result


def attributed_many(rows) -> list[dict]:
    """Record dicts plus creator/updater emails, resolving users once."""
    results = [dict(row) for row in rows]
    email_map = email_map_for(results)
    return [attributed(row, email_map) for row in results]
