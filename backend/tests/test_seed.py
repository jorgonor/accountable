"""Seed data tests: fixed sample-data counts."""

from backend.database import engine
from backend import models
from backend.seed import seed, _SEED_USER_EMAIL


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


def test_seed_attributes_records_to_seed_user():
    seed()
    with engine.connect() as conn:
        users = conn.execute(models.users.select()).mappings().all()
        records = (
            list(conn.execute(models.organizations.select()).mappings().all())
            + list(conn.execute(models.contacts.select()).mappings().all())
            + list(conn.execute(models.deals.select()).mappings().all())
            + list(conn.execute(models.activities.select()).mappings().all())
        )
    assert len(users) == 1
    assert users[0]["email"] == _SEED_USER_EMAIL
    seed_user_id = users[0]["id"]
    assert records
    for record in records:
        assert record["created_by_id"] == seed_user_id
        assert record["updated_by_id"] == seed_user_id


def test_seed_usd_currencies_and_usd_deals():
    seed()
    with engine.connect() as conn:
        currencies = (
            conn.execute(models.organization_currencies.select()).mappings().all()
        )
        org_ids = {r["organization_id"] for r in currencies}
        orgs = conn.execute(models.organizations.select()).mappings().all()
        deals = conn.execute(models.deals.select()).mappings().all()
    assert org_ids == {o["id"] for o in orgs}
    assert all(r["currency"] == "USD" for r in currencies)
    assert all(d["currency"] == "USD" for d in deals)


def test_seed_reset_clears_rates_and_audit():
    seed()
    with engine.begin() as conn:
        conn.execute(models.exchange_rates.insert().values(currency="EUR", rate=0.9))
        conn.execute(
            models.audit_log.insert().values(
                entity_type="organization",
                entity_ref="1",
                action="add",
                field="name",
                previous_value=None,
                new_value="X",
            )
        )
    seed()
    with engine.connect() as conn:
        assert conn.execute(models.exchange_rates.select()).mappings().all() == []
        assert conn.execute(models.audit_log.select()).mappings().all() == []
        currencies = (
            conn.execute(models.organization_currencies.select()).mappings().all()
        )
    assert currencies and all(r["currency"] == "USD" for r in currencies)


def test_seed_reset_keeps_exactly_one_user():
    seed()
    seed()
    with engine.connect() as conn:
        users = conn.execute(models.users.select()).mappings().all()
    assert len(users) == 1
    assert users[0]["email"] == _SEED_USER_EMAIL
