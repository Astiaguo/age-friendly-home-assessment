import pytest

from eval.review import assess


def record(i, n, v):
    return {
        "id": str(i),
        "sha256": str(i),
        "room": "hallway",
        "focus": "floor_clutter",
        "round": n,
        "result": {"status": "review", "answers": {"floor_clutter": v}},
    }


def test_complete_reference():
    labels = {str(i): ["...." + code, "fixture"] for i, code in enumerate("++--+-??")}
    values = [True, False, True, False, "unclear", "unclear", True, False]
    records = [record(i, n, v) for n in range(1, 4) for i, v in enumerate(values)]
    report, identities = assess(labels, records)
    m = report["rounds"][0]
    assert [
        m[k] for k in ("TP", "FP", "FN", "TN", "outside_positive", "outside_negative")
    ] == [1] * 6
    assert m["precision"] == m["recall"] == 0.5
    assert m["operational_recall"] == 1 / 3 and m["coverage"] == 4 / 6
    assert m["predicted_positive"] == 3 and report["stable_images"] == 8
    with pytest.raises(ValueError):
        assess(labels, records[:-1])
    with pytest.raises(ValueError):
        assess(labels, records + [records[0]])
    with pytest.raises(ValueError):
        assess(labels, records, {**identities, "0": None})
    with pytest.raises(ValueError):
        assess({**labels, "0": [".....", "missing"]}, records)


def test_unknown_only():
    records = [record(0, n, False if n == 3 else "unclear") for n in range(1, 4)]
    result, _ = assess({"0": ["....?", "out of frame"]}, records)
    m = result["rounds"][0]
    assert m["n"] == 0 and m["precision"] is None and m["operational_recall"] is None
    assert m["unknown_abstention"] == 1
    assert result["stable_images"] == 0
