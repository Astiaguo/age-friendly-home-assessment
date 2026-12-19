from demo import example
from eval.run_eval import Sample, evaluate
from src.api import assess


def test_metrics():
    h = "no_toilet_grab_bar"

    def sample(present):
        return Sample(
            photo="synthetic",
            room="bathroom",
            conditions=["fall_risk"],
            labels={h: {"present": present, "level": "high" if present else None}},
        )

    values = iter([True] * 3 + [True, False, False] + [False] * 6 + ["unclear"] * 3)

    def run(_):
        req = example(0)
        req.mock.facts[0].observed = next(values)
        return assess(req)

    result = evaluate([sample(p) for p in (True, False, True, False, True)], run)
    assert result["hazards"][h] == {
        "TP": 1,
        "FP": 1,
        "FN": 2,
        "TN": 1,
        "abstained": 1,
        "precision": 0.5,
        "recall": 1 / 3,
    }
    assert result["grade_agreement"] == 2 / 5
    assert result["repeatability"] == 4 / 5


def test_empty():
    assert evaluate([])["repeatability"] is None
