import pytest
from pydantic import ValidationError

from src.family import Note, extract_note
from src.guided import hazards
from src.matrix import RULES, evaluate
from src.mobile import Resident, Space
from src.visual import catalog, observe


@pytest.mark.parametrize(
    "text",
    [
        "马桶旁边的玻璃隔断上装了一个专用承重扶手",
        "马桶旁柜体上集成了扶手",
        "马桶旁有落地式扶手",
        "坐便器侧面安装了可折叠扶手",
    ],
)
def test_mounting_is_not_a_requirement(text):
    result = extract_note(Note(room="bathroom", text=text))
    (candidate,) = result["candidates"]
    assert candidate.feature == "no_toilet_grab_bar" and candidate.value is False


@pytest.mark.parametrize(
    "text",
    [
        "马桶旁有玻璃门把手",
        "马桶旁的柜子上可能有扶手",
        "马桶旁没有拍到扶手",
        "淋浴区有毛巾架",
    ],
)
def test_ambiguous_support(text):
    assert not extract_note(Note(room="bathroom", text=text))["candidates"]


def test_photo_fields_match_matrix_without_creating_grades():
    seen = set()
    resident = Resident(
        id="r", revision=1, conditions=["wheelchair"], transfer="assisted"
    )
    for room in ("kitchen", "bedroom", "hallway", "bathroom"):
        fields = catalog(room)
        space = Space(
            room=room, id="a", source="vision", answers={}, visual=list(fields)
        )
        rows = evaluate(space, resident, {})
        seen.update(r["rule"] for r in rows)
        assert all(r["status"] == "Q" for r in rows)
        for rule, label in fields.values():
            assert any(r["rule"] == rule and label in r["visual"] for r in rows)
    assert seen == set(RULES) and len(seen) == 42
    with pytest.raises(ValidationError):
        Space(
            room="bedroom", id="x", source="vision", answers={}, visual=["toilet_grip"]
        )


def test_support_in_view_and_reported_but_unreachable(monkeypatch):
    def fake(client, image, prompt, fields):
        return {k: "yes" if k in ("toilet_grip", "wash_mat") else "no" for k in fields}

    monkeypatch.setattr("src.local_vision.request", fake)
    monkeypatch.setattr("src.local_vision.locate", lambda *_: [])
    result = observe("jpeg", "bathroom", hazards("bathroom"), True)
    assert set(result["answers"].values()) == {"unclear"}
    answers = result["answers"] | {"no_toilet_grab_bar": False}
    space = Space(
        room="bathroom",
        id="b",
        source="vision",
        answers=answers,
        visual=result["visual"],
    )
    for profile, choice, expected in [
        ("independent", "不涉及此活动", "NA"),
        ("cane", "符合日常使用需求", 0),
        ("walker", next(iter(RULES["W02"].options)), 2),
        ("wheelchair", next(iter(RULES["W02"].options)), 2),
    ]:
        resident = Resident(id="r", revision=1, conditions=[profile])
        rows = {r["id"]: r for r in evaluate(space, resident, {"W02": choice})}
        assert rows["W02"]["status"] == expected
        assert rows["W02"]["fact"] == "马桶旁有扶手"
        assert rows["W02"]["visual"] and rows["W03"]["status"] == "Q"


def test_locations_filter_unseen_invalid_and_overlapping():
    from src.visual import locations

    point = {"code": "hob", "x": 200, "y": 510}
    seen = ["hob", "pendant"]
    assert locations(
        [
            point,
            point,
            None,
            dict(point, x=-1),
            dict(point, code="toilet"),
            dict(point, y=True),
        ],
        seen,
    ) == [point]
    assert not locations([point, dict(point, code="pendant", x=215)], seen)
