"""Pipeline tests: grouping by stage with position, position reindexing."""

from backend.database import engine
from backend import models


def _positions_by_stage(client, stage):
    resp = client.get("/api/pipeline")
    assert resp.status_code == 200
    for column in resp.json()["columns"]:
        if column["stage"] == stage:
            return [d["position"] for d in column["deals"]]
    return []


def test_pipeline_has_all_six_stages(client):
    resp = client.get("/api/pipeline")
    assert resp.status_code == 200
    stages = [c["stage"] for c in resp.json()["columns"]]
    assert stages == ["new", "qualified", "proposal", "negotiation", "won", "lost"]


def test_deals_grouped_by_stage_ordered_by_position(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.post("/api/deals", json={"organization_id": org["id"], "name": "A", "stage": "new", "value_cents": 1000, "probability": 10, "position": 3})
    client.post("/api/deals", json={"organization_id": org["id"], "name": "B", "stage": "new", "value_cents": 1000, "probability": 10, "position": 1})
    client.post("/api/deals", json={"organization_id": org["id"], "name": "C", "stage": "qualified", "value_cents": 1000, "probability": 25, "position": 1})

    resp = client.get("/api/pipeline")
    new_deals = [d["name"] for d in resp.json()["columns"][0]["deals"]]
    assert new_deals == ["B", "A"]
    qualified_deals = [d["name"] for d in resp.json()["columns"][1]["deals"]]
    assert qualified_deals == ["C"]


def test_position_reindexing_persists(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    deal_a = client.post("/api/deals", json={"organization_id": org["id"], "name": "A", "stage": "new", "value_cents": 1000, "probability": 10, "position": 1}).json()
    deal_b = client.post("/api/deals", json={"organization_id": org["id"], "name": "B", "stage": "new", "value_cents": 1000, "probability": 10, "position": 2}).json()

    # Reindex: A moves to position 2, B to position 1.
    client.patch(f"/api/deals/{deal_a['id']}", json={"position": 2})
    client.patch(f"/api/deals/{deal_b['id']}", json={"position": 1})

    assert _positions_by_stage(client, "new") == [1, 2]
    names = [d["name"] for d in client.get("/api/pipeline").json()["columns"][0]["deals"]]
    assert names == ["B", "A"]
