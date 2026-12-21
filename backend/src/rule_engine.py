import yaml

from .schemas import ROOT, Finding, Rule
from .text_extractor import extract

RULES = [
    Rule(**r)
    for r in yaml.safe_load((ROOT / "rules/aging_home_rules.yaml").read_text())
]


def match_rule(hazard, conditions) -> Rule:
    """Shared first-match severity lookup, independent of observation confidence."""
    return next(
        r
        for r in RULES
        if r.hazard == hazard
        and (not r.conditions_any or set(r.conditions_any).intersection(conditions))
    )


def apply(request, observations):
    tile, extra = extract(request.text)
    facts = list(observations.facts)
    questions, findings = [], []
    for fact in extra:
        if any(x.hazard == fact.hazard and x.observed is False for x in facts):
            questions.append("文字与观察不一致，请核实门槛高差。")
        facts = [x for x in facts if x.hazard != fact.hazard]
        while any(x.fact_id == fact.fact_id for x in facts):
            fact.fact_id += "x"
        facts.append(fact)
    for fact in facts:
        h = fact.hazard
        if h.startswith("no_") and request.room != "bathroom":
            continue
        rule = match_rule(h, request.conditions)
        if fact.observed == "unclear" or fact.confidence < 0.8:
            questions.append(f"请补拍或核实是否存在「{rule.hazard_zh}」。")
        elif fact.observed and not (tile and h == "no_shower_anti_slip_mat"):
            findings.append(
                Finding(
                    **rule.model_dump(),
                    fact_id=fact.fact_id,
                    confidence=fact.confidence,
                )
            )
    return facts, findings, questions
