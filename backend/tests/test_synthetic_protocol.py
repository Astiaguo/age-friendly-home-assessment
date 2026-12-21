"""Regression contracts for simulated inputs. No clinical or field accuracy claims."""

import pytest

from eval.score_synthetic import classify, summarize
from src.matrix import evaluate
from src.mobile import Resident, Space


def test_abstention_is_not_a_negative_prediction():
    rows = [
        {"outcome": classify(label, answer)}
        for label in [True, False]
        for answer in [True, False, "unclear"]
    ]
    summary = summarize(rows)
    assert summary["TP"] == summary["FP"] == summary["TN"] == summary["FN"] == 1
    assert summary["precision"] == summary["recall"] == 0.5
    assert summary["coverage"] == 4 / 6
    assert summary["operational_recall"] == 1 / 3
    missing = summarize([{"outcome": "missed_positive"}])
    assert missing["precision"] is None and missing["recall"] is None
    assert missing["operational_recall"] == 0


# Fixed activity answers, independent of the image benchmark. Do not derive the
# expected integer by reading the live catalogue under test.
@pytest.mark.parametrize(
    "room,key,answer,expected",
    [
        ("hallway", "T07", "反复尝试才能开关", 1),
        ("bedroom", "R07", "常用衣物取放费力", 1),
        ("bathroom", "W07", "排水不畅或水进入干区", 1),
        ("kitchen", "K01", "常需深弯腰或高举", 1),
        ("hallway", "T05", "实际碰脚、卡轮或费力跨越", 2),
        ("bedroom", "R01", "按平时协助方式仍难坐起、站起或移位", 2),
        (
            "bathroom",
            "W02",
            "明确需要借力，但支点缺失、不可达、松动或只能扶非承重物",
            2,
        ),
        ("kitchen", "K04", "看不清操作点", 2),
        ("hallway", "T07", "不能从内部打开唯一出口", 3),
        ("bedroom", "R01", "无法完成且下次无人协助", 3),
        ("bathroom", "W02", "唯一借力点已松脱或失稳", 3),
        ("kitchen", "K04", "当前仍在看不清火源或刀刃时操作", 3),
    ],
)
def test_activity_contract(room, key, answer, expected):
    s = Space(id="space", room=room, source="manual", answers={})
    resident = Resident(id="resident", revision=1, conditions=["independent"])
    rows = evaluate(s, resident, {key: answer})
    row = next(r for r in rows if r["id"] == key)
    assert (row["status"], row["reason"]) == (expected, answer)
