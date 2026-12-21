import json

import httpx
from fastapi.testclient import TestClient

from phone import paired_app
from src import local_vision


def test_pairing():
    origin = "http://192.168.0.2:8050"
    client = TestClient(paired_app("192.168.0.2", "abc"), base_url=origin)
    assert client.get("/health").status_code == 403
    assert (
        client.post("/pair", headers={"origin": origin, "x-pair": "bad"}).status_code
        == 403
    )
    assert (
        client.post("/pair", headers={"origin": origin, "x-pair": "abc"}).status_code
        == 204
    )
    assert client.get("/health").status_code == 200
    assert (
        client.post(
            "/api/v1/photo", headers={"origin": "http://example.org"}
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/assessment",
            headers={"origin": origin},
            json={"room": "bathroom", "conditions": ["fall_risk"], "budget": 300},
        ).json()["plan"]["total"]
        == 195
    )


def test_local(monkeypatch):
    data = {
        "scene": "kitchen",
        "door_threshold": "no",
        "floor_clutter": "yes",
        "poor_night_lighting": "yes",
    }

    def fake(self, url, json):
        assert url == "http://127.0.0.1:11434/api/generate"
        assert json["images"] == ["test"]
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"response": serialize(data)},
        )

    serialize = json.dumps
    monkeypatch.setattr(httpx.Client, "post", fake)
    keys = ["floor_clutter", "poor_night_lighting", "door_threshold"]
    assert local_vision.analyze("test", "kitchen", keys)["answers"] == {
        "floor_clutter": True,
        "poor_night_lighting": "unclear",
        "door_threshold": "unclear",
    }
    assert (
        local_vision.analyze("test", "kitchen", ["door_threshold"])["answers"][
            "door_threshold"
        ]
        is False
    )
    for scene in ("kitchen", "other", "unknown", None):
        if scene:
            data["scene"] = scene
        else:
            data.pop("scene")
        review = local_vision.analyze("test", "bedroom", keys)
        assert review["status"] == "review"
        assert review["detected_room"] == (scene or "unknown")
        assert review["answers"]["floor_clutter"] is True
        assert review["answers"]["poor_night_lighting"] == "unclear"
    data.update(
        scene="bedroom", toilet_grab_bar="no", toilet_view="yes", T02="yes", W06="yes"
    )
    mixed = ["floor_clutter", "no_toilet_grab_bar"]
    review = local_vision.analyze("test", "bathroom", mixed)
    assert review["answers"] == {"floor_clutter": True, "no_toilet_grab_bar": "unclear"}
    assert set(review["cues"]) == {"T02"}
    data.update(
        scene="bathroom",
        toilet_grab_bar="yes",
        shower_grab_bar="no",
        shower_wall_view="yes",
    )
    assert local_vision.analyze(
        "test", "bathroom", ["no_toilet_grab_bar", "no_shower_grab_bar"]
    )["answers"] == {"no_toilet_grab_bar": False, "no_shower_grab_bar": True}


def test_visual_context_is_not_a_grade(monkeypatch):
    def fake(self, url, json):
        assert "W06" in json["format"]["properties"]
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"response": '{"scene":"bathroom","W06":"yes","W04":"unknown"}'},
        )

    monkeypatch.setattr(httpx.Client, "post", fake)
    result = local_vision.analyze(
        "test", "bathroom", ["floor_clutter", "door_threshold"]
    )
    assert list(result["cues"]) == ["W06"]
    assert set(result["answers"].values()) == {"unclear"}


def test_overview_partial_view(monkeypatch):
    data = {
        "scene": "unknown",
        "toilet_grab_bar": "no",
        "toilet_view": "no",
        "shower_grab_bar": "no",
        "shower_floor_view": "yes",
        "shower_anti_slip_mat": "no",
    }

    def fake(self, url, **kwargs):
        return httpx.Response(
            200, request=httpx.Request("POST", url), json={"response": json.dumps(data)}
        )

    monkeypatch.setattr(httpx.Client, "post", fake)
    keys = ["no_toilet_grab_bar", "no_shower_grab_bar", "no_shower_anti_slip_mat"]
    assert local_vision.analyze("test", "bathroom", keys)["answers"] == {
        keys[0]: "unclear",
        keys[1]: "unclear",
        keys[2]: True,
    }
    data.clear()
    assert local_vision.analyze("test", "bathroom", keys)["status"] == "fallback"
