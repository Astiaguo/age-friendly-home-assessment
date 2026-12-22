import pytest

from src.matrix import RULES, evaluate
from src.mobile import Resident, Space

ok = "符合日常使用需求"
na = "不涉及此活动"
unknown = "还不清楚"


@pytest.mark.parametrize("key", list(RULES))
def test_branches(key):
    room = {
        "T": "hallway",
        "S": "hallway",
        "Y": "hallway",
        "W": "bathroom",
        "K": "kitchen",
        "R": "bedroom",
    }[key[0]]
    space = Space(id="s", room=room, source="manual", answers={})
    p = Resident(id="a", revision=1, conditions=["independent"])

    def row(answer):
        return next(
            r
            for r in evaluate(space, p, {key: answer} if answer else {})
            if r["id"] == key
        )

    for answer, want in [
        (None, "Q"),
        (ok, 0),
        (na, "NA"),
        (unknown, "U"),
        *RULES[key].options.items(),
    ]:
        r = row(answer)
        assert r["status"] == want
        assert r["rule"] == key and r["source"] and r["basis"] and r["action"]
    p.incidents = {"s": [key]}
    assert row(next(iter(RULES[key].options)))["status"] == 3


def test_profiles():
    assert len(RULES) == 42
    bed = Space(
        id="bed",
        room="bedroom",
        source="vision",
        answers={"floor_clutter": False, "poor_night_lighting": True},
    )
    bath = Space(
        id="bath",
        room="bathroom",
        source="vision",
        answers={
            "door_threshold": True,
            "no_toilet_grab_bar": True,
            "no_shower_grab_bar": True,
        },
    )
    for i, mode in enumerate(["independent", "cane", "walker", "wheelchair"]):
        p = Resident(id=mode, revision=1, conditions=[mode, "night_waking"])
        bedroom = {
            "T01": ok if i < 2 else unknown,
            "T11": unknown,
            "R01": ok if not i else unknown,
            "R02": unknown,
            "R03": unknown if i else na,
            "R04": unknown,
            "R05": unknown,
        }
        bathroom = {
            "T03": ok,
            "W01": ok if not i else unknown,
            "W03": ok,
            "W06": ok if i < 2 else unknown,
            "W07": ok,
            "W08": unknown,
            "W08b": unknown,
        }
        if i < 2:
            bathroom.update(T05=ok, W04=na, W05=na, W09=na)
        else:
            bathroom["W05"] = "需要坐洗却没有稳定适用坐位"
        if not i:
            bathroom["W02"] = na
        if i in (1, 2):
            bathroom["W02"] = "明确需要借力，但支点缺失、不可达、松动或只能扶非承重物"
        if i == 2:
            bathroom["W04"] = "需要支撑但无合适支点或已有扶手不可用"
        if i == 3:
            bathroom["W09"] = unknown
        for space, choices, keys, expected in [
            (
                bed,
                bedroom,
                "T01 T02 T10 T11 R01 R02 R03 R04 R05 R06 R07 R08",
                "00UU QQQQ 2222 UUUU 0UUU UUUU -UUU UUUU UUUU QQQQ QQQQ QQQQ",
            ),
            (
                bath,
                bathroom,
                "T03 T05 W01 W02 W03 W04 W05 W06 W07 W08 W08b W09",
                "0000 00UU 0UUU -22Q 0000 --2Q --22 00UU 0000 UUUU UUUU --QU",
            ),
        ]:
            results = {
                r["id"]: str(r["status"]).replace("NA", "-")
                for r in evaluate(space, p, choices)
            }
            for key, want in zip(keys.split(), expected.split(), strict=True):
                assert results[key] == want[i], (mode, key)


def test_priority():
    space = Space(
        id="bed",
        room="bedroom",
        source="manual",
        answers={"floor_clutter": True, "poor_night_lighting": True},
    )

    def first(condition):
        return evaluate(
            space, Resident(id="p", revision=1, conditions=[condition]), {}
        )[0]["id"]

    assert first("wheelchair") == "T01"
    assert first("low_vision") == "T10"


def test_every_review_answer_reaches_the_report():
    from itertools import product

    from src.guided import hazards
    from src.matrix import LINKS

    person = Resident(id="a", revision=1, conditions=["independent"])
    for room in ("bathroom", "kitchen", "hallway", "bedroom"):
        fields = hazards(room)
        for values in product((True, False, "unclear"), repeat=len(fields)):
            answers = dict(zip(fields, values, strict=True))
            space = Space(id="home", room=room, source="manual", answers=answers)
            rows = evaluate(space, person, {})
            found = [key for row in rows for key in row["observed"]]
            assert sorted(found) == sorted(k for k, v in answers.items() if v is True)
            for row in rows:
                if row["observed"]:
                    assert LINKS[row["rule"]] in row["observed"] and row["fact"]


def test_parallel_evidence_is_preserved_without_duplicate_grades():
    space = Space(
        id="home",
        room="bathroom",
        source="manual",
        answers={
            "no_shower_anti_slip_mat": True,
            "poor_night_lighting": True,
            "no_toilet_grab_bar": True,
        },
        details={"slippery": True, "missing_night_light": True},
    )
    p = Resident(id="a", revision=1, conditions=["independent"])
    for choice in ({}, {"W02": na}, {"W02": unknown}):
        rows = {r["rule"]: r for r in evaluate(space, p, choice)}
        assert set(rows["W03"]["observed"]) == {"no_shower_anti_slip_mat", "slippery"}
        assert set(rows["T10"]["observed"]) == {
            "poor_night_lighting",
            "missing_night_light",
        }
        assert rows["W03"]["status"] == rows["T10"]["status"] == 2
        assert rows["W02"]["observed"] == {"no_toilet_grab_bar": "马桶旁没有扶手"}
        assert rows["W02"]["status"] in ("Q", "U", "NA")


def test_device_and_combined_tasks_only_prioritize_existing_problems():
    def row(mode, key, room, needs=(), confirmed=True):
        p = Resident(id="p", revision=1, conditions=[mode], difficulties=set(needs))
        s = Space(id="s", room=room, source="manual", answers={})
        choices = {key: next(iter(RULES[key].options))} if confirmed else {}
        return next(r for r in evaluate(s, p, choices) if r["id"] == key)

    assert [
        row(m, "K01", "kitchen")["need"]
        for m in ("independent", "cane", "walker", "wheelchair")
    ] == [0, 0, 0, 1]
    assert (
        row("walker", "R06", "bedroom")["need"] > row("cane", "R06", "bedroom")["need"]
    )
    for key, room in [("T10", "bedroom"), ("W02", "bathroom")]:
        needs = ("rise", "contrast")
        active = row("independent", key, room, needs)
        assert active["need"] == 2 and active["direct"]
        assert row("independent", key, room, needs, False)["need"] == 0
