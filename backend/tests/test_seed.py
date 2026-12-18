"""Seed data tests: fixed sample-data counts."""

from backend.database import engine
from backend import models
from backend.seed import seed


def test_seed_fixed_counts():
    seed()
    with engine.connect() as conn:
        orgs = conn.execute(models.organizations.select()).mappings().all()
        contacts = conn.execute(models.contacts.select()).mappings().all()
        deals = conn.execute(models.deals.select()).mappings().all()
        activities = conn.execute(models.activities.select()).mappings().all()
    assert len(orgs) == 2
    assert len(contacts) == 4
    assert len(deals) == 7
    assert len(activities) == 11


def test_seed_counts_by_organization():
    seed()
    with engine.connect() as conn:
        org1 = (
            conn.execute(
                models.organizations.select().where(
                    models.organizations.c.name == "Acme Corp"
                )
            )
            .mappings()
            .first()
        )
        assert org1 is not None
        org2 = (
            conn.execute(
                models.organizations.select().where(
                    models.organizations.c.name == "Globex"
                )
            )
            .mappings()
            .first()
        )
        assert org2 is not None
        c1 = (
            conn.execute(
                models.contacts.select().where(
                    models.contacts.c.organization_id == org1["id"]
                )
            )
            .mappings()
            .all()
        )
        c2 = (
            conn.execute(
                models.contacts.select().where(
                    models.contacts.c.organization_id == org2["id"]
                )
            )
            .mappings()
            .all()
        )
        d1 = (
            conn.execute(
                models.deals.select().where(
                    models.deals.c.organization_id == org1["id"]
                )
            )
            .mappings()
            .all()
        )
        d2 = (
            conn.execute(
                models.deals.select().where(
                    models.deals.c.organization_id == org2["id"]
                )
            )
            .mappings()
            .all()
        )
    assert len(c1) == 2
    assert len(c2) == 2
    assert len(d1) == 3
    assert len(d2) == 4


def test_seed_value_cents_is_integer():
    seed()
    with engine.connect() as conn:
        deals = conn.execute(models.deals.select()).mappings().all()
    for deal in deals:
        assert isinstance(deal["value_cents"], int)
        assert not isinstance(deal["value_cents"], float)


def test_seed_activities_exactly_one_of_contact_or_deal():
    seed()
    with engine.connect() as conn:
        activities = conn.execute(models.activities.select()).mappings().all()
    assert len(activities) == 11
    for activity in activities:
        assert (activity["contact_id"] is None) != (activity["deal_id"] is None)
