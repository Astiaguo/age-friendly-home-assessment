import pytest
from fastapi.testclient import TestClient

from src.mobile import app
from src.trace_logger import lookup

client = TestClient(app)
url = "/api/v1/demo/assess"


@pytest.mark.parametrize("budget,total,high", [(0, 0, 0), (300, 195, 2), (400, 355, 3)])
def test_demo_trace(budget, total, high):
    response = client.post(url, json={"budget": budget, "conditions": ["fall_risk"]})
    assert response.status_code == 200
    data = response.json()
    assert data["plan"]["total"] == total
    assert data["plan"]["coverage"][0] == high
    assert lookup(data["trace_id"])["budget_plan"] == data["plan"]
    assert client.get("/traces/" + data["trace_id"]).status_code == 404


@pytest.mark.parametrize(
    "condition,count",
    [
        ("independent", 2),
        ("cane", 4),
        ("wheelchair", 4),
        ("night_waking", 3),
        ("low_vision", 3),
    ],
)
def test_profile(condition, count):
    data = client.post(url, json={"budget": 600, "conditions": [condition]}).json()
    assert sum(f["level"] == "high" for f in data["findings"]) == count


@pytest.mark.parametrize(
    "change",
    [
        {"conditions": []},
        {"conditions": ["cane", "wheelchair"]},
        {"image_base64": "a"},
        {"budget": -1},
        {"budget": 100_000_000},
    ],
)
def test_invalid(change):
    assert (
        client.post(
            url, json={"budget": 300, "conditions": ["fall_risk"], **change}
        ).status_code
        == 422
    )

def test_demo_accepts_budget_above_1000():
    response = client.post(url, json={"budget": 1250, "conditions": ["fall_risk"]})
    assert response.status_code == 200
