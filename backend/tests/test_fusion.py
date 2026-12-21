import base64
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter

from src import trace_logger
from src.mobile import app

client = TestClient(app)


def parse(text, room="bathroom"):
    r = client.post("/api/v2/family-note", json={"text": text, "room": room})
    assert r.status_code == 200
    return [(c["feature"], c["value"]) for c in r.json()["candidates"]]


@pytest.mark.parametrize(
    "phrase,key,value",
    [
        ("马桶旁没装扶手", "no_toilet_grab_bar", True),
        ("马桶旁有扶手", "no_toilet_grab_bar", False),
        ("淋浴区有安全扶手", "no_shower_grab_bar", False),
        ("没有门槛", "door_threshold", False),
        ("地上有杂物", "floor_clutter", True),
        ("淋浴区没有防滑垫", "no_shower_anti_slip_mat", True),
        ("夜间看不清路", "poor_night_lighting", True),
        ("地面不滑", "slippery", False),
        ("洗完澡偶尔有积水", "standing_water", True),
    ],
)
def test_extract(phrase, key, value):
    assert parse(phrase) == [(key, value)]
    assert not trace_logger.LOG.exists()


def test_scope_uncertainty_and_conflicts():
    assert not parse(
        "厨房有门槛，没看清马桶旁有没有扶手，不确定是不是防滑砖。地上有杂物吗？"
    )
    assert not parse("马桶旁没装扶手", "bedroom")
    assert parse("门外有门槛，门内没有门槛") == [
        ("door_threshold", True),
        ("door_threshold", False),
    ]
    assert parse("地砖是防滑砖，但湿了以后还是会打滑") == [
        ("anti_slip_tile", True),
        ("slippery", True),
    ]


def test_confirmed_tile_needs_experience_too():
    def assess(details):
        space = {
            "room": "bathroom",
            "id": "bath",
            "source": "vision",
            "answers": {"no_shower_anti_slip_mat": True},
            "details": details,
        }
        r = client.post(
            "/api/v2/assessment",
            json={
                "home": {"revision": 1, "mode": "live", "spaces": [space]},
                "resident": {"id": "p", "revision": 1, "conditions": ["independent"]},
                "budgets": {"bath": 300},
            },
        )
        return r.json()["reports"]["bath"]["findings"]

    assert assess({"anti_slip_tile": True})
    assert assess({"anti_slip_tile": True, "slippery": True})
    assert not assess({"anti_slip_tile": True, "slippery": False})


def check(im):
    buf = BytesIO()
    im.save(buf, "PNG")
    return client.post(
        "/api/v1/photo",
        json={"room": "bedroom", "image": base64.b64encode(buf.getvalue()).decode()},
    ).json()


def test_quality_feedback():
    for color in [5, 250]:
        r = check(Image.new("L", (256, 256), color))
        assert r["status"] == "retake" and not r["checks"]["exposure"]
    im = Image.new("L", (256, 256), 255)
    ImageDraw.Draw(im).rectangle((50, 50, 205, 205), fill=15)
    assert check(im)["checks"]["backlight"] is False
    im = Image.new("L", (256, 256), 100)
    ImageDraw.Draw(im).rectangle((50, 50, 205, 205), fill=240)
    assert check(im.filter(ImageFilter.GaussianBlur(12)))["checks"]["clarity"] is False
    result = check(im)
    assert result["status"] == "ready" and all(result["checks"].values())


def test_grab_bar_and_lighting_are_distinct():
    assert parse("马桶旁边没有扶手，没有夜灯，夜间照明不足") == [
        ("no_toilet_grab_bar", True),
        ("missing_night_light", True),
        ("poor_night_lighting", True),
    ]
    assert not parse("不知道有没有夜灯")
