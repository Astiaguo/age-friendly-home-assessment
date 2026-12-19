import pytest

from demo import example
from src.rule_engine import RULES, apply
from src.text_extractor import extract


@pytest.mark.parametrize(
    "conditions,levels",
    [
        ([], ["medium", "medium", "high", "high", "medium", "low"]),
        (["wheelchair", "low_vision"], ["high"] * 5 + ["medium"]),
    ],
)
def test_rules(conditions, levels):
    req = example(300)
    req.conditions = conditions
    facts, findings, questions = apply(req, req.mock)
    assert not questions
    assert [f.level for f in findings] == levels
    assert len({r.id for r in RULES}) == len(RULES)
    for fact, finding in zip(facts, findings):
        assert finding.fact_id == fact.fact_id
        assert finding.version and finding.source and finding.suggestion


@pytest.mark.parametrize(
    "text,expected", [("防滑砖", False), ("不是防滑砖", True), ("", True)]
)
def test_slip(text, expected):
    req = example(0)
    req.text = text
    assert any(f.id == "R-01" for f in apply(req, req.mock)[1]) == expected


@pytest.mark.parametrize(
    "observed,confidence", [("unclear", 1.0), (True, 0.79), (False, 0.2)]
)
def test_uncertainty(observed, confidence):
    req = example(0)
    req.mock.facts[2].observed = observed
    req.mock.facts[2].confidence = confidence
    _, findings, questions = apply(req, req.mock)
    assert len(questions) == 1 and len(findings) == 5


def test_family():
    assert not extract("无门槛")[1]
    req = example(0)
    req.text = "门口有台阶"
    req.mock.facts[3].observed = False
    facts, findings, questions = apply(req, req.mock)
    assert questions and len(facts) == len(findings) == 6
