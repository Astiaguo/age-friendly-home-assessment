import base64
import io
import json

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from src import perception, trace_logger
from src.mobile import app

client = TestClient(app)


@pytest.mark.parametrize(
    "room,count", [("bathroom", 6), ("bedroom", 2), ("kitchen", 2), ("hallway", 2)]
)
def test_rooms(room, count):
    answers = client.get("/api/v1/sample/" + room).json()
    profile = {"conditions": ["cane"], "budget": 300, "room": room, "answers": answers}
    call = lambda: client.post("/api/v1/assessment", json=profile)
    assert len(call().json()["findings"]) == count
    profile["answers"] = {k: "unclear" for k in answers}
    data = call().json()
    assert len(data["pending"]) == len(answers)
    assert data["plan"]["total"] == 0 and not data["findings"]
    profile["answers"] = {}
    assert call().status_code == 422
    assert not trace_logger.LOG.exists()


def test_consent_and_model(monkeypatch):
    for k, v in {
        "VLM_URL": "https://example.org/v1",
        "VLM_MODEL": "fake",
        "VLM_API_KEY": "fake",
        "ENABLE_MOBILE_VISION": "1",
    }.items():
        monkeypatch.setenv(k, v)
    img = Image.new("L", (128, 128), 100)
    ImageDraw.Draw(img).rectangle((20, 20, 90, 90), fill=240)
    buf = io.BytesIO()
    img.save(buf, "JPEG")
    payload = {"room": "bedroom", "image": base64.b64encode(buf.getvalue()).decode()}
    calls = []

    def fake(*args):
        calls.append(args)
        fields = json.loads(args[1][args[1].index("{") :])
        return json.dumps(
            {k: "yes" if k == "raised_edge" else "unknown" for k in fields}
        )

    monkeypatch.setattr(perception, "complete", fake)

    def check(**extra):
        return client.post("/api/v1/photo", json=payload | extra)

    assert check(image="invalid").json()["status"] == "retake"
    assert check().json()["provider"] == "example.org"
    assert check(consent_host="other.org").status_code == 403 and not calls
    assert check(consent_host="example.org").json()["answers"] == {
        "door_threshold": True,
        "floor_clutter": "unclear",
        "poor_night_lighting": "unclear",
    }
    assert len(calls) == 1
    assert check(consent_host="example.org", focus="floor_clutter").json()[
        "answers"
    ] == {"floor_clutter": "unclear"}
    assert "path_objects" in calls[-1][-1] and "raised_edge" not in calls[-1][-1]
    monkeypatch.setattr(perception, "complete", lambda *args: "bad")
    assert check(consent_host="example.org").json()["status"] == "fallback"
    assert not trace_logger.LOG.exists()
