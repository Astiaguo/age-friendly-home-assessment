"""Offline rescore of complete, photo-scoped references. No images or model calls."""

import argparse
import json
from collections import Counter
from pathlib import Path

from src.guided import hazards

from .local import rate
from .score_synthetic import classify, summarize

KEYS = (
    "no_toilet_grab_bar",
    "no_shower_grab_bar",
    "no_shower_anti_slip_mat",
    "door_threshold",
    "floor_clutter",
)
TRUTH = {"+": True, "-": False, "?": None}


def assess(labels, records, baseline=None):
    runs = {}
    hashes = {}
    for row in records:
        i, n = row["id"], row["round"]
        if (i, n) in runs or i not in labels or n not in (1, 2, 3):
            raise ValueError("Unexpected or duplicate photo round")
        identity = (row["sha256"], row["room"], row["focus"])
        if hashes.setdefault(i, identity) != identity or (
            baseline is not None and baseline.get(i) != identity
        ):
            raise ValueError("Photo or scope changed")
        expected = set(hazards(row["room"])) & set(KEYS)
        if row["focus"]:
            if row["focus"] not in expected:
                raise ValueError("Invalid focus")
            expected = {row["focus"]}
        codes, note = labels[i]
        if (
            not note
            or len(codes) != len(KEYS)
            or {k for k, v in zip(KEYS, codes) if v != "."} != expected
            or set(codes) - set("+-?.")
        ):
            raise ValueError("Incomplete reference")
        result = row["result"]
        if result["status"] != "review":
            raise ValueError("Incomplete inference")
        answers = result["answers"]
        if set(answers) - {"poor_night_lighting"} != expected or any(
            type(v) is not bool and v != "unclear" for v in answers.values()
        ):
            raise ValueError("Invalid answer scope")
        runs[i, n] = {k: answers[k] for k in expected}
    if len(runs) != 3 * len(labels) or len({v[0] for v in hashes.values()}) != len(
        labels
    ):
        raise ValueError("Incomplete or duplicate sample")
    rows = []
    for i, (codes, _) in labels.items():
        for key, code in zip(KEYS, codes, strict=True):
            if code == ".":
                continue
            values = [runs[i, n][key] for n in (1, 2, 3)]
            rows.append(
                {"id": i, "feature": key, "truth": TRUTH[code], "answers": values}
            )

    def metrics(items, n):
        scored = []
        unknown = Counter()
        for r in items:
            v = r["answers"][n]
            if r["truth"] is None:
                unknown[str(v)] += 1
            else:
                scored.append({"outcome": classify(r["truth"], v)})
        m = summarize(scored)
        return {
            **m,
            "outside_positive": unknown["True"],
            "outside_negative": unknown["False"],
            "unknown_abstention": unknown["unclear"],
            "predicted_positive": m["TP"] + m["FP"] + unknown["True"],
            "reference_accuracy": rate(m["TP"] + m["TN"], len(scored)),
        }

    return {
        "rounds": [metrics(rows, n) for n in range(3)],
        "features": {
            k: metrics([r for r in rows if r["feature"] == k], 0) for k in KEYS
        },
        "stable_images": sum(runs[i, 1] == runs[i, 2] == runs[i, 3] for i in labels),
        "answered_images": sum(
            any(type(v) is bool for v in runs[i, 1].values()) for i in labels
        ),
        "rows": rows,
    }, hashes


def compare(root):
    refs = json.loads((root / "reference-v2.json").read_text())
    baseline = None
    reports = {}
    for group, filename in zip(
        ("A", "B", "C", "D", "E", "mobile"),
        ("additional", "split", "photos-C", "photos-D", "photos-E", "current-3"),
        strict=True,
    ):
        records = [
            json.loads(s)
            for s in (root / (filename + ".jsonl")).read_text().splitlines()
        ]
        reports[group], baseline = assess(refs, records, baseline)
    return reports


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    print(json.dumps(compare(parser.parse_args().root), indent=2))
