import pytest
from fastapi.testclient import TestClient

from src.mobile import app
from src.trace_logger import lookup

client = TestClient(app)
url = "/api/v2/assessment"


@pytest.fixture
def payload():
    return {
        "home": {
            "mode": "live",
            "revision": 3,
            "spaces": [
                {
                    "id": "bath1",
                    "room": "bathroom",
                    "source": "vision",
                    "answers": {"no_toilet_grab_bar": True},
                },
                {"id": "bath2", "room": "bathroom", "source": "manual", "answers": {}},
                {
                    "id": "bed",
                    "room": "bedroom",
                    "source": "manual",
                    "answers": {"floor_clutter": True},
                },
            ],
        },
        "resident": {"id": "a", "revision": 1, "conditions": ["independent"]},
        "budgets": {"bath1": 300, "bath2": 0, "bed": 150},
    }


def test_switch_without_images(payload):
    result = client.post(url, json=payload)
    assert result.status_code == 200
    a = result.json()
    assert a["revision"] == 3 and a["resident_id"] == "a"
    assert len(a["reports"]["bath2"]["pending"]) == 6
    assert not a["reports"]["bath2"]["findings"]
    assert a["reports"]["bed"]["findings"][0]["hazard"] == "floor_clutter"
    assert all(lookup(r["trace_id"]) is None for r in a["reports"].values())
    payload["resident"] = {"id": "b", "revision": 2, "conditions": ["wheelchair"]}
    b = client.post(url, json=payload).json()
    assert b["resident_revision"] == 2 and b["resident_id"] == "b"
    assert b["reports"]["bath1"]["findings"][0]["level"] == "high"
    assert a["reports"]["bath1"]["findings"][0]["level"] == "medium"
    assert b["reports"]["bed"]["findings"][0]["hazard"] == "floor_clutter"
    payload["resident"] = {"id": "c", "revision": 1, "conditions": ["walker"]}
    assert client.post(url, json=payload).status_code == 200


@pytest.mark.parametrize(
    "change",
    [
        lambda p: p["home"]["spaces"][1].update(id="bath1"),
        lambda p: p["home"]["spaces"][0].update(source="sample"),
        lambda p: p["resident"].update(conditions=["walker", "cane"]),
        lambda p: p["home"]["spaces"][1].update(image="not-accepted"),
        lambda p: p["budgets"].update(missing=1),
        lambda p: p["home"]["spaces"][2].update(answers={"no_toilet_grab_bar": True}),
    ],
)
def test_invalid_snapshot(payload, change):
    change(payload)
    assert client.post(url, json=payload).status_code == 422


def test_matrix_report_is_independent_of_room_budgets(payload):
    payload["resident"]["activities"] = {}
    old = client.post(url, json=payload).json()["reports"]
    del payload["budgets"]
    fresh = client.post(url, json=payload).json()["reports"]
    for key, report in fresh.items():
        assert set(report) == {"trace_id", "checks"}
        assert report["checks"] == old[key]["checks"]
    assert next(c for c in fresh["bed"]["checks"] if c["id"] == "T01")["status"] == 2
    payload["resident"]["activities"]["absent"] = {}
    assert client.post(url, json=payload).status_code == 422


def test_incidents_never_silently_fall_back_to_the_demo(payload):
    payload["resident"]["incidents"] = {"bed": ["T01"]}
    assert client.post(url, json=payload).status_code == 422
    payload["resident"]["activities"] = {}
    checks = client.post(url, json=payload).json()["reports"]["bed"]["checks"]
    assert next(c for c in checks if c["id"] == "T01")["status"] == 3
