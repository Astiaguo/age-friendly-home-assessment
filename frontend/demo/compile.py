"""Compile per-check profile modifiers. No room answers or budgets are precomputed."""

import json
from itertools import combinations
from pathlib import Path

from src.matrix import RULES, VERSION, evaluate
from src.mobile import Resident, Space

root = Path(__file__).parent
features = ["low_vision", "night_waking", "fall_risk"]
profiles = [
    [mobility, *extra]
    for mobility in ["independent", "cane", "walker", "wheelchair"]
    for n in range(4)
    for extra in combinations(features, n)
]
policy = {}
for room in ["bathroom", "bedroom", "hallway", "kitchen"]:
    space = Space(id="s1", room=room, source="sample", answers={})

    def evaluate_for(conditions, choices, space=space):
        person = Resident(id="p1", revision=1, conditions=conditions)
        return evaluate(space, person, choices)

    rows = evaluate_for(["independent"], {})
    choices = {row["id"]: row["options"][0] for row in rows}
    for conditions in profiles:
        for row in evaluate_for(conditions, choices):
            key = row["rule"]
            rule = policy.setdefault(key, {"base": 0, "boost": []})
            if len(conditions) == 1:
                if conditions == ["independent"]:
                    rule["base"] = row["need"]
                elif row["need"] > rule["base"]:
                    rule["boost"].append(conditions[0])
            if (
                len(conditions) == 2
                and conditions[0] == "independent"
                and row["need"] > rule["base"]
            ):
                rule["boost"].append(conditions[1])
            assert (
                max(rule["base"], int(bool(set(rule["boost"]) & set(conditions))))
                == row["need"]
            )
assert policy.keys() == RULES.keys()
(root / "private").mkdir(exist_ok=True)
(root / "private/policy.json").write_text(
    json.dumps(
        {
            "version": VERSION,
            "rules": {
                k: {"base": v["base"], "boost": sorted(set(v["boost"]))}
                for k, v in policy.items()
            },
        }
    )
)
