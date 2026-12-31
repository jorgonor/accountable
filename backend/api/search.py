"""Global search API router.

GET /api/search?q= finds organizations by name, contacts by name or email, and
deals by name — case-insensitively, the same way on SQLite and Postgres
(SQLAlchemy ``ilike``). Soft-deleted records are never returned. An empty query
returns empty result lists.

``escape_like`` is shared with the list endpoints' ``?search=`` parameters.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import ColumnElement, or_, select

from backend.auth import get_current_user
from backend.database import engine
from backend import models

router = APIRouter(
    prefix="/search",
    tags=["search"],
    dependencies=[Depends(get_current_user)],
)


def escape_like(value: str) -> str:
    """Escape the LIKE/ILIKE wildcards in a user-supplied search term."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def ilike_any(term: str, columns) -> ColumnElement[bool]:
    """OR of case-insensitive substring matches on the given columns."""
    pattern = f"%{escape_like(term)}%"
    return or_(*[column.ilike(pattern, escape="\\") for column in columns])


@router.get("")
def global_search(q: str = Query(default="")):
    """Search organizations, contacts and deals (case-insensitive substring).

    Matches organization names, contact names or emails, and deal names.
    Returns ``{"organizations": [...], "contacts": [...], "deals": [...]}``.
    """
    term = q.strip()
    result: dict = {"organizations": [], "contacts": [], "deals": []}
    if not term:
        return result
    with engine.connect() as conn:
        from backend.api.organizations import serialize_organizations

        org_rows = _search(
            conn, models.organizations, [models.organizations.c.name], term
        )
        result["organizations"] = serialize_organizations(org_rows, conn=conn)
        result["contacts"] = _search(
            conn,
            models.contacts,
            [models.contacts.c.name, models.contacts.c.email],
            term,
        )
        result["deals"] = _search(conn, models.deals, [models.deals.c.name], term)
    return result


def _search(conn, table, columns, term: str) -> list[dict]:
    query = (
        select(table)
        .where(table.c.deleted_at.is_(None), ilike_any(term, columns))
        .order_by(table.c.name.asc())
    )
    return [dict(row) for row in conn.execute(query).mappings().all()]
