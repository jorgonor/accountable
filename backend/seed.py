"""Fixed sample data for Accountable.

Inserts a fixed set of sample records into a new/empty database. Counts are
fixed for MVP (not configurable):

- 2 organizations
- 2 contacts per organization (4 total)
- 3 deals for organization 1 and 4 deals for organization 2 (7 total)
- 1 activity per contact and per deal (11 total)

Called on first start / new database and by ``npm run seed`` (which resets the
database to the sample data).
"""

import datetime

from backend.database import engine, init_db
from backend import models


def _days_from_today(days: int) -> datetime.date:
    """A date relative to today, so sample-data close and follow-up dates stay
    meaningful whenever the seed runs. Date columns need Python date objects."""
    return datetime.date.today() + datetime.timedelta(days=days)


_ORGANIZATIONS = [
    {
        "name": "Acme Corp",
        "website": "https://acme.example",
        "industry": "Technology",
        "notes": "A long-standing technology partner.",
    },
    {
        "name": "Globex",
        "website": "https://globex.example",
        "industry": "Manufacturing",
        "notes": "Manufacturing customer with several active deals.",
    },
]

_CONTACTS = [
    # organization 1
    {
        "organization_id": 1,
        "name": "Dana Reed",
        "email": "dana@acme.example",
        "phone": "+1-555-0101",
        "job_title": "Head of Procurement",
        "status": "customer",
    },
    {
        "organization_id": 1,
        "name": "Sam Lee",
        "email": "sam@acme.example",
        "phone": "+1-555-0102",
        "job_title": "Operations Manager",
        "status": "qualified",
    },
    # organization 2
    {
        "organization_id": 2,
        "name": "Robin Park",
        "email": "robin@globex.example",
        "phone": "+1-555-0201",
        "job_title": "VP of Operations",
        "status": "lead",
    },
    {
        "organization_id": 2,
        "name": "Casey Morris",
        "email": "casey@globex.example",
        "phone": "+1-555-0202",
        "job_title": "Plant Manager",
        "status": "qualified",
    },
]

_DEALS = [
    # organization 1: 3 deals
    {
        "organization_id": 1,
        "contact_id": 1,
        "name": "Acme ERP rollout",
        "stage": "proposal",
        "value_cents": 7500000,
        "probability": 50,
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 1,
        "contact_id": 2,
        "name": "Acme support renewal",
        "stage": "qualified",
        "value_cents": 2500000,
        "probability": 25,
        "actual_close_date": None,
        "position": 2,
    },
    {
        "organization_id": 1,
        "contact_id": 1,
        "name": "Acme training",
        "stage": "new",
        "value_cents": 1200000,
        "probability": 10,
        "actual_close_date": None,
        "position": 3,
    },
    # organization 2: 4 deals
    {
        "organization_id": 2,
        "contact_id": 3,
        "name": "Globex line upgrade",
        "stage": "negotiation",
        "value_cents": 12000000,
        "probability": 75,
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 2,
        "contact_id": 3,
        "name": "Globex maintenance",
        "stage": "won",
        "value_cents": 4500000,
        "probability": 100,
        "actual_close_date": _days_from_today(-3),
        "position": 2,
    },
    {
        "organization_id": 2,
        "contact_id": 4,
        "name": "Globex audit",
        "stage": "lost",
        "value_cents": 800000,
        "probability": 0,
        "actual_close_date": _days_from_today(-45),
        "position": 3,
    },
    {
        "organization_id": 2,
        "contact_id": 4,
        "name": "Globex consulting",
        "stage": "new",
        "value_cents": 3000000,
        "probability": 10,
        "actual_close_date": None,
        "position": 4,
    },
]

_ACTIVITIES = [
    # one per contact (contact_id set, deal_id NULL)
    {
        "contact_id": 1,
        "deal_id": None,
        "type": "call",
        "description": "Introductory call with Dana Reed.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": 2,
        "deal_id": None,
        "type": "email",
        "description": "Sent proposal follow-up to Sam Lee.",
        "follow_up_date": _days_from_today(3),
        "done": False,
    },
    {
        "contact_id": 3,
        "deal_id": None,
        "type": "note",
        "description": "Robin Park is evaluating vendors for Q3.",
        "follow_up_date": _days_from_today(-2),
        "done": False,
    },
    {
        "contact_id": 4,
        "deal_id": None,
        "type": "call",
        "description": "Quarterly check-in with Casey Morris.",
        "follow_up_date": None,
        "done": True,
    },
    # one per deal (deal_id set, contact_id NULL)
    {
        "contact_id": None,
        "deal_id": 1,
        "type": "note",
        "description": "Proposal submitted for Acme ERP rollout.",
        "follow_up_date": None,
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 2,
        "type": "call",
        "description": "Discovery call for Acme support renewal.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 3,
        "type": "email",
        "description": "Pricing sheet sent for Acme training.",
        "follow_up_date": None,
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 4,
        "type": "note",
        "description": "Negotiating terms for Globex line upgrade.",
        "follow_up_date": None,
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 5,
        "type": "email",
        "description": "Signed contract for Globex maintenance.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 6,
        "type": "note",
        "description": "Globex audit went to a competitor.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 7,
        "type": "call",
        "description": "Initial call for Globex consulting.",
        "follow_up_date": None,
        "done": False,
    },
]

_SEED_ORDER = [models.organizations, models.contacts, models.deals, models.activities]


def _now():
    return datetime.datetime.now()


def seed() -> None:
    """Reset the database to the fixed sample data (delete all, then insert).

    Ensures the tables exist first so the command works on a brand-new
    database as well as an existing one.
    """
    init_db()
    with engine.begin() as conn:
        # Hard-delete in child-first order (safe for a reset tool; not the API).
        for table in models.DELETE_ORDER:
            conn.execute(table.delete())
        conn.execute(models.organizations.insert(), _ORGANIZATIONS)
        conn.execute(models.contacts.insert(), _CONTACTS)
        conn.execute(models.deals.insert(), _DEALS)
        conn.execute(models.activities.insert(), _ACTIVITIES)


def seed_if_empty() -> None:
    """Insert sample data only if the database is empty (first start)."""
    with engine.connect() as conn:
        if conn.execute(models.organizations.select()).first() is None:
            seed()


if __name__ == "__main__":
    seed()
    print("Seeded sample data.")
