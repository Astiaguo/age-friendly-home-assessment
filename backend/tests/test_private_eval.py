import pytest

from eval.local import Case, measure


def test_offline():
    key = "floor_clutter"
    cases = [
        Case(
            household="one",
            photo=str(i),
            room="bedroom",
            split="test",
            labels={key: label},
        )
        for i, label in enumerate([True, True, True, False, False, "occluded"])
    ]
    cases[0].grades = {"T01": 2}
    cases[1].corrections = {key: True}

    def run(c):
        return {key: [True, False, "unclear", False, True, "unclear"][int(c.photo)]}

    out = measure(cases, run)
    row = out["hazards"][key]
    assert out["grade_agreement"] == out["repeatability"] == row["correction_rate"] == 1
    assert row["precision"] == row["recall"] == 0.5
    assert row["operational_recall"] == row["abstention"] == 1 / 3
    cases[0].split = "development"
    with pytest.raises(ValueError, match="leakage"):
        measure(cases, run)
    assert measure([])["grade_agreement"] is None


def test_abstentions_are_separate_from_true_negatives():
    cases = [
        Case(
            household="a",
            photo=str(i),
            room="bedroom",
            split="test",
            labels={"floor_clutter": False},
        )
        for i in range(3)
    ]

    def predict(case):
        return {"floor_clutter": [False, True, "unclear"][int(case.photo)]}

    row = measure(cases, predict)["hazards"]["floor_clutter"]
    assert row["false_positive_rate"] == 0.5
    assert row["operational_false_positive_rate"] == 1 / 3
    cases[1].photo = "./0"
    with pytest.raises(ValueError, match="Duplicate photo"):
        measure(cases, predict)
