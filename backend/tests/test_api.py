import base64
from io import BytesIO
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from demo import example
from src import perception, trace_logger
from src.api import app

client = TestClient(app)


def photo(value):
    im = Image.new("L", (128, 128), value)
    if value == 100:
        ImageDraw.Draw(im).rectangle((20, 20, 90, 90), fill=240)
    buf = BytesIO()
    im.save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def post(**params):
    response = client.post("/assess", json=dict(room="bathroom", budget=300, **params))
    assert response.status_code == 200
    return response.json()


def test_replay():
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get(f"/traces/{uuid4()}").status_code == 404
    assert client.post("/assess", json={}).status_code == 422
    reports = [
        client.post("/assess", json=example(b).model_dump()).json() for b in (300, 400)
    ]
    assert reports[0]["trace_id"] != reports[1]["trace_id"]
    for r in reports:
        entry = client.get("/traces/" + r["trace_id"]).json()
        assert entry["final_report"] == r
        assert len(entry["matched_rules"]) == 6


@pytest.mark.parametrize("image", ["invalid", photo(0), photo(255), photo(125)])
def test_retake(image):
    report = post(image_base64=image)
    assert report["status"] == "retake" and report["plan"] is None


def test_text():
    assert post(text="有门槛")["findings"][0]["id"] == "R-02"


def test_adapter(monkeypatch):
    image = photo(100)
    monkeypatch.setattr(perception, "vision", lambda *args: "bad response")
    r = post(image_base64=image, text="private text")
    assert r["status"] == "fallback" and r["checklist"]
    log = trace_logger.LOG.read_text()
    assert not any(s in log for s in [image, "private text", "bad response"])
    assert client.get("/traces/" + r["trace_id"]).json()["retry_count"] == 1
    monkeypatch.setattr(
        perception, "vision", lambda *args: example(0).mock.model_dump_json()
    )
    assert len(post(image_base64=image)["findings"]) == 6


def test_http_adapter(monkeypatch):
    calls = []

    class Response:
        def raise_for_status(self):
            pass

        def json(self):
            content = (
                example(300).mock.model_dump_json() if len(calls) == 2 else "invalid"
            )
            return {"choices": [{"message": {"content": content}}]}

    def fake_post(url, **kwargs):
        calls.append(kwargs["json"])
        return Response()

    for key in ("URL", "MODEL", "API_KEY"):
        monkeypatch.setenv("VLM_" + key, "mock-only")
    monkeypatch.setattr(perception.httpx, "post", fake_post)
    result = post(image_base64=photo(100))
    assert result["status"] == "ok" and len(calls) == 2
    assert "json_invalid" in calls[1]["messages"][0]["content"][0]["text"]
    assert "mock-only" not in trace_logger.LOG.read_text()


def test_blur():
    im = Image.linear_gradient("L")
    buf = BytesIO()
    im.save(buf, "PNG")
    report = post(image_base64=base64.b64encode(buf.getvalue()).decode())
    assert report["status"] == "retake" and "模糊" in report["checklist"][0]
