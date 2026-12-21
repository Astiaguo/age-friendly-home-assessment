"""Compare fixed development photos and diagrams separately, without inference."""

import json
import sys
from pathlib import Path
from statistics import mean

from src.rule_engine import match_rule

from .ablation import read
from .score_synthetic import classify, summarize
from .split import score
from .synthetic import MODEL, load, order


def identity(rows):
    return [(r["round"], r["id"], r["sha256"], r["room"], r["focus"]) for r in rows]


def compare(root, group):
    cases = {}
    if group == "photos":
        labels = json.loads((root / "labels.json").read_text())
        old = read(root / "additional.jsonl")
        split = read(root / "split.jsonl")
    else:
        fixtures, imgs, manifest = load(root / "synthetic")
        cases = {c["photo"]: c for c in fixtures}
        labels = {k: v["labels"] for k, v in cases.items()}
        old = []
        for row, (n, c) in zip(
            read(root / "synthetic/predictions.jsonl"), order(fixtures), strict=True
        ):
            if (
                row["round"],
                row["photo"],
                row["manifest"],
                row["sha256"],
                row["key"],
            ) != (
                n,
                c["photo"],
                manifest,
                imgs[c["photo"]][0],
                next(iter(c["labels"])),
            ):
                raise ValueError("fixture mismatch")
            old.append(dict(row, id=row["photo"], room=c["room"], focus=row["key"]))
        split = old
    out = {}
    for arm in "ABCDE":
        rows = (
            old
            if arm == "A"
            else split
            if arm == "B"
            else read(root / f"{group}-{arm}.jsonl")
        )
        if identity(rows) != identity(old):
            raise ValueError(f"{group} {arm}: incomplete or changed inputs")
        for r in rows:
            if arm in "CDE" and r["arm"] != arm:
                raise ValueError("wrong arm")
            for part in r["result"].get("parts", {"main": r["result"]}).values():
                if part.get("model") != MODEL or part["status"] != "review":
                    raise ValueError("model mismatch or failed call")
        a = score(rows, labels)
        a["calls"] = sum(len(r["result"].get("parts", {"one": 1})) for r in rows) * (
            2 if arm == "D" else 1
        )
        a["mean_seconds"] = mean(r["seconds"] for r in rows) if arm in "CDE" else None
        a["rounds"] = [
            summarize(
                [{"outcome": classify(r["truth"], r["answers"][n])} for r in a["rows"]]
            )
            for n in range(3)
        ]
        a["stable_correct"] = sum(
            r["outcome"] in ("TP", "TN") and len(set(r["answers"])) == 1
            for r in a["rows"]
        )
        if cases:
            positives = [r for r in a["rows"] if r["truth"]]
            a["grade_match_positive"] = sum(
                r["answers"][0] is True
                and match_rule(r["feature"], cases[r["id"]]["conditions"]).level
                == cases[r["id"]]["expected_severity"]
                for r in positives
            )
        else:
            a["unseen_toilet_answers"] = sum(
                r["id"] == "P06"
                and type(r["result"]["answers"].get("no_toilet_grab_bar")) is bool
                for r in rows
            )
        out[arm] = a
    return out


if __name__ == "__main__":
    root = Path(sys.argv[1])
    for group in ("photos", "synthetic"):
        result = compare(root, group)
        (root / f"{group}-ABCDE.json").write_text(json.dumps(result, indent=2))
