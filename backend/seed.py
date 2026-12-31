"""Fixed sample data for Accountable.

Inserts sample records into a new/empty database. The record lists below are
pools (supersets) of the seeded data: how many organizations, contacts, deals
and activities are actually inserted is limited by ``backend/seed.toml``
(``[sample_data]``), read through ``_sample_data_counts()``. Records beyond the
configured totals are ignored, so editing ``seed.toml`` scales the reset data
without any code change.

The first records of each pool are the ones the default configuration seeds
(2 organizations, 4 contacts, 7 deals, 11 activities per ``seed.toml``);
pools are ordered by organization, so any configured prefix stays internally
consistent (an organization's contacts come before its deals and activities).
If a configured count still cuts away a record another kept record references
(for example more deals than contacts), ``seed()`` repairs the dangling
references (see ``_repair_references``): records belonging to organizations
cut off by the configured total are dropped (``organization_id`` is required),
a deal whose main contact was cut keeps ``contact_id`` NULL, and an activity
left without either its contact or its deal is dropped (the data model
requires exactly one of the two).

Open deals carry ``expected_close_date`` values relative to today — some in the
past (running late) and some in the near future (expected soon) — and won/lost
deals carry ``actual_close_date`` values spread over recent months, so the
dashboard is alive on first start (docs/spec.md section 1.1, "Sample data").

Seeding is a full reset: it hard-deletes every row (including the local
``users`` table) and inserts one dedicated seed user (``_SEED_USER_EMAIL``),
to whose integer id every sample record's ``created_by_id`` /
``updated_by_id`` points. Real users sign in through Supabase and are
find-or-created in the ``users`` table on their first request
(see ``backend/auth.py``).

Called on first start / new database and by ``npm run seed`` (which resets the
database to the sample data).
"""

import datetime
import tomllib
from pathlib import Path

from sqlalchemy import select

from backend.database import engine, init_db
from backend import models

_CONFIG_PATH = Path(__file__).resolve().parent / "config.toml"
_SEED_CONFIG_PATH = Path(__file__).resolve().parent / "seed.toml"

# The dedicated user every sample record is attributed to (created by seed()).
_SEED_USER_EMAIL = "seed@accountable.local"


def _load_config(path: Path) -> dict:
    """Load a TOML configuration file with the standard-library tomllib."""
    with open(path, "rb") as f:
        return tomllib.load(f)


def _stage_default_probability() -> dict:
    """Stage -> default probability of close, from external configuration."""
    return _load_config(_CONFIG_PATH).get("stage_default_probability", {})


def _sample_data_counts() -> dict:
    """Sample-data record totals, from external configuration (seed.toml)."""
    return _load_config(_SEED_CONFIG_PATH).get("sample_data", {})


def _configured_count(counts: dict, key: str, pool: list) -> int:
    """How many records of one type to insert: the configured total from
    ``seed.toml``, capped at the pool size. A missing key means "use the whole
    pool"."""
    limit = counts.get(key)
    if limit is None:
        return len(pool)
    return max(0, min(int(limit), len(pool)))


def _days_from_today(days: int) -> datetime.date:
    """A date relative to today, so sample-data close and follow-up dates stay
    meaningful whenever the seed runs. Date columns need Python date objects."""
    return datetime.date.today() + datetime.timedelta(days=days)


_ORGANIZATIONS = [
    # 1-2: seeded by the default configuration (and referenced by tests).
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
    # Pool beyond the default totals, ordered by organization.
    {
        "name": "Bluefin Energy",
        "website": "https://bluefin.example",
        "industry": "Energy",
        "notes": "Regional energy provider evaluating grid tooling.",
    },
    {
        "name": "Northwind Trading",
        "website": "https://northwind.example",
        "industry": "Retail",
        "notes": "Retail group modernising its point-of-sale stack.",
    },
    {
        "name": "Vantage Finance",
        "website": "https://vantage.example",
        "industry": "Finance",
        "notes": "Finance firm with strict compliance requirements.",
    },
    {
        "name": "Cornerstone Health",
        "website": "https://cornerstone.example",
        "industry": "Healthcare",
        "notes": "Clinic network consolidating its scheduling tools.",
    },
    {
        "name": "Helios Construction",
        "website": "https://helios.example",
        "industry": "Construction",
        "notes": "Construction company planning a safety push.",
    },
    {
        "name": "Solstice Media",
        "website": "https://solstice.example",
        "industry": "Media",
        "notes": "Media agency with retainer-based campaigns.",
    },
    {
        "name": "Aurora Logistics",
        "website": "https://aurora.example",
        "industry": "Logistics",
        "notes": "Logistics provider optimising delivery routes.",
    },
    {
        "name": "Titan Materials",
        "website": "https://titan.example",
        "industry": "Manufacturing",
        "notes": "Materials supplier renegotiating its agreements.",
    },
]

_CONTACTS = [
    # Organizations 1-2: seeded by the default configuration.
    # organization 1 (Acme Corp)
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
    # organization 2 (Globex)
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
    # Pool beyond the default totals, ordered by organization.
    # organization 3 (Bluefin Energy)
    {
        "organization_id": 3,
        "name": "Morgan Ellis",
        "email": "morgan@bluefin.example",
        "phone": "+1-555-0301",
        "job_title": "Grid Planning Lead",
        "status": "lead",
    },
    # organization 4 (Northwind Trading)
    {
        "organization_id": 4,
        "name": "Riley Chen",
        "email": "riley@northwind.example",
        "phone": "+1-555-0401",
        "job_title": "Head of Retail Systems",
        "status": "customer",
    },
    # organization 5 (Vantage Finance)
    {
        "organization_id": 5,
        "name": "Jordan Blake",
        "email": "jordan@vantage.example",
        "phone": "+1-555-0501",
        "job_title": "Compliance Manager",
        "status": "qualified",
    },
    # organization 6 (Cornerstone Health)
    {
        "organization_id": 6,
        "name": "Avery Quinn",
        "email": "avery@cornerstone.example",
        "phone": "+1-555-0601",
        "job_title": "Operations Director",
        "status": "lead",
    },
    # organization 7 (Helios Construction)
    {
        "organization_id": 7,
        "name": "Skyler Novak",
        "email": "skyler@helios.example",
        "phone": "+1-555-0701",
        "job_title": "Site Safety Officer",
        "status": "customer",
    },
    # organization 8 (Solstice Media)
    {
        "organization_id": 8,
        "name": "Devon Price",
        "email": "devon@solstice.example",
        "phone": "+1-555-0801",
        "job_title": "Account Director",
        "status": "qualified",
    },
    # organization 9 (Aurora Logistics)
    {
        "organization_id": 9,
        "name": "Reese Fontaine",
        "email": "reese@aurora.example",
        "phone": "+1-555-0901",
        "job_title": "Logistics Analyst",
        "status": "lead",
    },
    # organization 10 (Titan Materials)
    {
        "organization_id": 10,
        "name": "Kamal Ortiz",
        "email": "kamal@titan.example",
        "phone": "+1-555-1001",
        "job_title": "Supply Chain Manager",
        "status": "customer",
    },
]

_DEALS = [
    # Organizations 1-2: seeded by the default configuration. Open deals set
    # expected_close_date relative to today — some running late (in the past),
    # some expected soon (in the near future); won/lost deals carry actual
    # close dates over recent months.
    # organization 1 (Acme Corp): 3 deals
    {
        "organization_id": 1,
        "contact_id": 1,
        "name": "Acme ERP rollout",
        "stage": "proposal",
        "value_cents": 7500000,
        "expected_close_date": _days_from_today(10),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 1,
        "contact_id": 2,
        "name": "Acme support renewal",
        "stage": "qualified",
        "value_cents": 2500000,
        "expected_close_date": _days_from_today(-6),
        "actual_close_date": None,
        "position": 2,
    },
    {
        "organization_id": 1,
        "contact_id": 1,
        "name": "Acme training",
        "stage": "new",
        "value_cents": 1200000,
        "expected_close_date": _days_from_today(21),
        "actual_close_date": None,
        "position": 3,
    },
    # organization 2 (Globex): 4 deals
    {
        "organization_id": 2,
        "contact_id": 3,
        "name": "Globex line upgrade",
        "stage": "negotiation",
        "value_cents": 12000000,
        "expected_close_date": _days_from_today(-2),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 2,
        "contact_id": 3,
        "name": "Globex maintenance",
        "stage": "won",
        "value_cents": 4500000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-3),
        "position": 2,
    },
    {
        "organization_id": 2,
        "contact_id": 4,
        "name": "Globex audit",
        "stage": "lost",
        "value_cents": 800000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-45),
        "position": 3,
    },
    {
        "organization_id": 2,
        "contact_id": 4,
        "name": "Globex consulting",
        "stage": "new",
        "value_cents": 3000000,
        "expected_close_date": _days_from_today(5),
        "actual_close_date": None,
        "position": 4,
    },
    # Pool beyond the default totals, ordered by organization.
    # organization 3 (Bluefin Energy): 2 deals
    {
        "organization_id": 3,
        "contact_id": 5,
        "name": "Bluefin grid study",
        "stage": "qualified",
        "value_cents": 5400000,
        "expected_close_date": _days_from_today(-4),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 3,
        "contact_id": 5,
        "name": "Bluefin tariff review",
        "stage": "won",
        "value_cents": 2100000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-35),
        "position": 2,
    },
    # organization 4 (Northwind Trading): 2 deals
    {
        "organization_id": 4,
        "contact_id": 6,
        "name": "Northwind POS upgrade",
        "stage": "new",
        "value_cents": 1800000,
        "expected_close_date": _days_from_today(7),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 4,
        "contact_id": 6,
        "name": "Northwind loyalty pilot",
        "stage": "proposal",
        "value_cents": 6750000,
        "expected_close_date": _days_from_today(14),
        "actual_close_date": None,
        "position": 2,
    },
    # organization 5 (Vantage Finance): 2 deals
    {
        "organization_id": 5,
        "contact_id": 7,
        "name": "Vantage compliance audit",
        "stage": "negotiation",
        "value_cents": 15000000,
        "expected_close_date": _days_from_today(-12),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 5,
        "contact_id": 7,
        "name": "Vantage branch rollout",
        "stage": "lost",
        "value_cents": 950000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-70),
        "position": 2,
    },
    # organization 6 (Cornerstone Health): 2 deals
    {
        "organization_id": 6,
        "contact_id": 8,
        "name": "Cornerstone scheduling tool",
        "stage": "new",
        "value_cents": 3200000,
        "expected_close_date": _days_from_today(30),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 6,
        "contact_id": 8,
        "name": "Cornerstone intake forms",
        "stage": "won",
        "value_cents": 4900000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-95),
        "position": 2,
    },
    # organization 7 (Helios Construction): 2 deals
    {
        "organization_id": 7,
        "contact_id": 9,
        "name": "Helios site survey",
        "stage": "proposal",
        "value_cents": 8400000,
        "expected_close_date": _days_from_today(3),
        "actual_close_date": None,
        "position": 1,
    },
    {
        "organization_id": 7,
        "contact_id": 9,
        "name": "Helios safety training",
        "stage": "qualified",
        "value_cents": 2650000,
        "expected_close_date": None,
        "actual_close_date": None,
        "position": 2,
    },
    # organization 8 (Solstice Media): 1 deal
    {
        "organization_id": 8,
        "contact_id": 10,
        "name": "Solstice campaign retainer",
        "stage": "negotiation",
        "value_cents": 11500000,
        "expected_close_date": _days_from_today(21),
        "actual_close_date": None,
        "position": 1,
    },
    # organization 9 (Aurora Logistics): 1 deal
    {
        "organization_id": 9,
        "contact_id": 11,
        "name": "Aurora route planning",
        "stage": "won",
        "value_cents": 3750000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-160),
        "position": 1,
    },
    # organization 10 (Titan Materials): 1 deal
    {
        "organization_id": 10,
        "contact_id": 12,
        "name": "Titan supply agreement",
        "stage": "lost",
        "value_cents": 1400000,
        "expected_close_date": None,
        "actual_close_date": _days_from_today(-20),
        "position": 1,
    },
]

_ACTIVITIES = [
    # One per contact (contact_id set, deal_id NULL) — organizations 1-2 are
    # seeded by the default configuration; the rest of the pool follows,
    # ordered by organization.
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
    # One per deal (deal_id set, contact_id NULL) — organizations 1-2.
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
    # Pool beyond the default totals: one activity per contact for organizations
    # 3-10, then per-deal activities for the pool deals. Follow-up dates are
    # relative to today (some due soon, some overdue) so the dashboard stays
    # alive at any configured scale.
    {
        "contact_id": 5,
        "deal_id": None,
        "type": "note",
        "description": "Morgan is scoping the grid study for next quarter.",
        "follow_up_date": _days_from_today(5),
        "done": False,
    },
    {
        "contact_id": 6,
        "deal_id": None,
        "type": "call",
        "description": "Riley confirmed the POS upgrade budget.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": 7,
        "deal_id": None,
        "type": "email",
        "description": "Sent the compliance audit questionnaire to Jordan.",
        "follow_up_date": _days_from_today(2),
        "done": False,
    },
    {
        "contact_id": 8,
        "deal_id": None,
        "type": "note",
        "description": "Avery asked for a scheduling demo after the expo.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": 9,
        "deal_id": None,
        "type": "call",
        "description": "Skyler requested safety training dates.",
        "follow_up_date": _days_from_today(7),
        "done": False,
    },
    {
        "contact_id": 10,
        "deal_id": None,
        "type": "email",
        "description": "Devon shared the campaign brief.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": 11,
        "deal_id": None,
        "type": "note",
        "description": "Reese is comparing route planning vendors.",
        "follow_up_date": _days_from_today(-3),
        "done": False,
    },
    {
        "contact_id": 12,
        "deal_id": None,
        "type": "call",
        "description": "Kamal reviewed the supply agreement terms.",
        "follow_up_date": None,
        "done": True,
    },
    # Per-deal activities for the pool deals (organizations 3-10).
    {
        "contact_id": None,
        "deal_id": 8,
        "type": "call",
        "description": "Kicked off the grid study with Bluefin's planning team.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 8,
        "type": "note",
        "description": "Grid study proposal drafted with Morgan.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 8,
        "type": "email",
        "description": "Sent the grid study outline to Bluefin.",
        "follow_up_date": _days_from_today(4),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 9,
        "type": "note",
        "description": "Tariff review signed; the deal closed last month.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 9,
        "type": "email",
        "description": "Countersigned tariff review is on file.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 9,
        "type": "note",
        "description": "Tariff review won; Bluefin referred us to Northwind.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 10,
        "type": "call",
        "description": "Kick-off call for the Northwind POS upgrade.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 10,
        "type": "email",
        "description": "Shared the POS upgrade scope document with Riley.",
        "follow_up_date": _days_from_today(6),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 10,
        "type": "note",
        "description": "Riley is collecting store-level requirements.",
        "follow_up_date": None,
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 11,
        "type": "note",
        "description": "Loyalty pilot proposal submitted.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 11,
        "type": "call",
        "description": "Walked Northwind through the loyalty pilot terms.",
        "follow_up_date": _days_from_today(9),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 12,
        "type": "email",
        "description": "Negotiating the compliance audit statement of work.",
        "follow_up_date": _days_from_today(-8),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 12,
        "type": "note",
        "description": "Jordan flagged a contract clause for legal review.",
        "follow_up_date": None,
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 12,
        "type": "call",
        "description": "Negotiation call on audit scope and pricing.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 13,
        "type": "note",
        "description": "Branch rollout went to an incumbent vendor.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 13,
        "type": "note",
        "description": "Loss review noted; revisit when the contract ends.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 14,
        "type": "note",
        "description": "Avery introduced the scheduling tool project.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 14,
        "type": "email",
        "description": "Sent the scheduling tool overview deck.",
        "follow_up_date": _days_from_today(12),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 15,
        "type": "note",
        "description": "Intake forms closed three months ago.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 15,
        "type": "email",
        "description": "Signed intake forms agreement is on file.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 16,
        "type": "call",
        "description": "Scoping call for the Helios site survey.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 16,
        "type": "email",
        "description": "Proposal sent for the site survey.",
        "follow_up_date": _days_from_today(1),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 17,
        "type": "note",
        "description": "Safety training requirements gathered from Skyler.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 17,
        "type": "email",
        "description": "Sent the safety training programme outline.",
        "follow_up_date": _days_from_today(15),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 18,
        "type": "note",
        "description": "Campaign retainer terms under negotiation.",
        "follow_up_date": None,
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 18,
        "type": "email",
        "description": "Devon asked for revised retainer pricing.",
        "follow_up_date": _days_from_today(5),
        "done": False,
    },
    {
        "contact_id": None,
        "deal_id": 18,
        "type": "call",
        "description": "Retainer negotiation call with Solstice.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 19,
        "type": "note",
        "description": "Route planning deal won earlier this year.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 19,
        "type": "email",
        "description": "Onboarding notes shared with Aurora.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 20,
        "type": "note",
        "description": "Titan supply agreement not renewed.",
        "follow_up_date": None,
        "done": True,
    },
    {
        "contact_id": None,
        "deal_id": 20,
        "type": "email",
        "description": "Kept in touch for the next agreement cycle.",
        "follow_up_date": _days_from_today(30),
        "done": False,
    },
]

_SEED_ORDER = [models.organizations, models.contacts, models.deals, models.activities]


def _now():
    return datetime.datetime.now()


def _repair_references(
    organizations: list, contacts: list, deals: list, activities: list
) -> tuple:
    """Repair references cut off by the configured totals (see the module
    docstring). Ids in the pools are 1-based positions: ``organization_id`` k
    refers to the k-th seeded organization, ``contact_id`` k to the k-th
    seeded contact, ``deal_id`` k to the k-th seeded deal. A reference is valid
    when the record it points at survived truncation. Returns
    ``(contacts, deals, activities)`` with dangling references repaired."""
    # organization_id is required on contacts and deals: records belonging to
    # organizations cut off by the configured total cannot be inserted, so
    # drop them (activities linked to dropped deals are dropped below).
    valid_orgs = range(1, len(organizations) + 1)
    contacts = [c for c in contacts if c["organization_id"] in valid_orgs]
    deals = [d for d in deals if d["organization_id"] in valid_orgs]

    valid_contacts = range(1, len(contacts) + 1)
    valid_deals = range(1, len(deals) + 1)
    for deal in deals:
        if deal["contact_id"] is not None and deal["contact_id"] not in valid_contacts:
            deal["contact_id"] = None
    kept_activities = []
    for activity in activities:
        contact_id = activity["contact_id"]
        deal_id = activity["deal_id"]
        if contact_id is not None and contact_id not in valid_contacts:
            contact_id = None
        if deal_id is not None and deal_id not in valid_deals:
            deal_id = None
        if contact_id is None and deal_id is None:
            continue  # the model requires exactly one of the two
        kept_activities.append(
            {**activity, "contact_id": contact_id, "deal_id": deal_id}
        )
    return contacts, deals, kept_activities


def _attribute(records: list, user_id: int) -> list:
    """Stamp sample records with the seed user's attribution columns."""
    return [
        {**record, "created_by_id": user_id, "updated_by_id": user_id}
        for record in records
    ]


def seed() -> None:
    """Reset the database to the sample data (delete all, then insert).

    Ensures the tables exist first so the command works on a brand-new
    database as well as an existing one. How many organizations, contacts,
    deals and activities are inserted is limited by the ``[sample_data]``
    counts in ``seed.toml`` (``_sample_data_counts()``): the hard-coded pools
    above are supersets, and only the configured totals are inserted. Deal
    probabilities come from ``config.toml``. Dangling references left by the
    configured truncation are repaired (see ``_repair_references``).

    The reset is total: every row is hard-deleted (including the ``users``
    table — real users are re-created when they next sign in), then one seed
    user is inserted and every sample record is attributed to it.
    """
    init_db()
    counts = _sample_data_counts()
    stage_probability = _stage_default_probability()
    organizations = _ORGANIZATIONS[
        : _configured_count(counts, "organizations", _ORGANIZATIONS)
    ]
    contacts = _CONTACTS[: _configured_count(counts, "contacts", _CONTACTS)]
    deals = [
        {
            **deal,
            "probability": stage_probability.get(deal["stage"], 0),
            "currency": deal.get("currency", "USD"),
        }
        for deal in _DEALS[: _configured_count(counts, "deals", _DEALS)]
    ]
    activities = _ACTIVITIES[: _configured_count(counts, "activities", _ACTIVITIES)]
    contacts, deals, activities = _repair_references(
        organizations, contacts, deals, activities
    )

    with engine.begin() as conn:
        # Hard-delete in child-first order (safe for a reset tool; not the API).
        for table in models.DELETE_ORDER:
            conn.execute(table.delete())
        # The dedicated user every sample record is attributed to.
        seed_user_result = conn.execute(
            models.users.insert().values(email=_SEED_USER_EMAIL)
        )
        seed_user_pk = seed_user_result.inserted_primary_key
        if not seed_user_pk:
            raise RuntimeError("the seed user was not inserted")
        seed_user_id = seed_user_pk[0]
        organizations = _attribute(organizations, seed_user_id)
        contacts = _attribute(contacts, seed_user_id)
        deals = _attribute(deals, seed_user_id)
        activities = _attribute(activities, seed_user_id)
        # Guard the empties: executing an insert with no rows renders as
        # "INSERT ... DEFAULT VALUES", which violates the NOT NULL columns.
        if organizations:
            conn.execute(models.organizations.insert(), organizations)
        if contacts:
            conn.execute(models.contacts.insert(), contacts)
        if deals:
            conn.execute(models.deals.insert(), deals)
        if activities:
            conn.execute(models.activities.insert(), activities)
        if organizations:
            org_ids = conn.execute(select(models.organizations.c.id)).scalars().all()
            conn.execute(
                models.organization_currencies.insert(),
                [{"organization_id": oid, "currency": "USD"} for oid in org_ids],
            )


def seed_if_empty() -> None:
    """Insert sample data only if the database is empty (first start)."""
    with engine.connect() as conn:
        if conn.execute(models.organizations.select()).first() is None:
            seed()


if __name__ == "__main__":
    seed()
    print("Seeded sample data.")
