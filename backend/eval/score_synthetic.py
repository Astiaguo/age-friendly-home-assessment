"""Offline replay of the paired visual experiment. No model calls or private photos."""

import argparse
import json
from collections import Counter
from pathlib import Path

from src.matrix import VERSION, evaluate
from src.mobile import Resident, Space
from src.rule_engine import match_rule

from .local import Case, measure, rate
from .synthetic import MODEL, load, order


def classify(truth, result):
    if result == "unclear":
        return "missed_positive" if truth else "unknown_negative"
    return ("T" if truth == result else "F") + ("P" if result else "N")


def summarize(rows):
    c = Counter(r["outcome"] for r in rows)
    tp, fp, fn, tn = (c[k] for k in ("TP", "FP", "FN", "TN"))
    return {
        "n": len(rows),
        "TP": tp,
        "FP": fp,
        "FN": fn,
        "TN": tn,
        "positive_abstentions": c["missed_positive"],
        "negative_abstentions": c["unknown_negative"],
        "precision": rate(tp, tp + fp),
        "recall": rate(tp, tp + fn),
        "operational_recall": rate(tp, tp + fn + c["missed_positive"]),
        "coverage": rate(tp + fp + fn + tn, len(rows)),
    }


def report(root):
    cases, imgs, manifest = load(root)
    records = [
        json.loads(line)
        for line in (root / "predictions.jsonl").read_text().splitlines()
    ]
    if len(records) != 3 * len(cases):
        raise ValueError("Require three complete rounds")
    all_outputs = {}
    responses = {}
    data = [
        Case.model_validate({k: v for k, v in c.items() if k != "expected_severity"})
        for c in cases
    ]
    for rec, (n, case) in zip(records, order(cases), strict=True):
        photo = case["photo"]
        key = next(iter(case["labels"]))
        if (
            rec["model"],
            rec["manifest"],
            rec["round"],
            rec["photo"],
            rec["sha256"],
            rec["key"],
        ) != (MODEL, manifest, n, photo, imgs[photo][0], key):
            raise ValueError("Unexpected record or data change")
        res = rec["result"]
        all_outputs[n, photo] = res
        answers = res.get("answers", {}) if res["status"] == "review" else {}
        if answers and (
            set(answers) != {key}
            or (not isinstance(answers[key], bool) and answers[key] != "unclear")
        ):
            raise ValueError("Unexpected model answer")
        responses[n, photo] = answers
    # Replay through the same evaluation harness used for private data.
    sequence = iter(records)

    def recorded(c):
        rec = next(sequence)
        if c.photo != rec["photo"]:
            raise ValueError("Shuffle mismatch")
        return responses[rec["round"], c.photo]

    reference = measure(data, recorded)
    rows = []
    for d, c in zip(cases, data, strict=True):
        ((key, truth),) = c.labels.items()
        ((check, target),) = c.grades.items()
        answers = [responses[n, c.photo] for n in (1, 2, 3)]
        values = [ans.get(key, "unclear") for ans in answers]
        first = values[0]
        row = next(
            r
            for r in evaluate(
                Space(id="x", room=c.room, source="vision", answers=answers[0]),
                Resident(id="p", revision=1, conditions=c.conditions),
                {},
            )
            if r["id"] == check
        )
        # Only map definite positives. Never manufacture model confidence or family answers.
        rule = match_rule(key, c.conditions)
        grade = (
            rule.level if first is True else "none" if first is False else "ungraded"
        )
        stable = bool(answers[0]) and len(set(values)) == 1
        rows.append(
            {
                "photo": c.photo,
                "feature": key,
                "condition": c.conditions[0],
                "truth": truth,
                "answers": values,
                "outcome": classify(truth, first),
                "repeatable": stable,
                "same_pipeline_output": all(
                    all_outputs[n, c.photo] == all_outputs[1, c.photo] for n in (2, 3)
                ),
                "statuses": [all_outputs[n, c.photo]["status"] for n in (1, 2, 3)],
                "expected_legacy": d["expected_severity"],
                "legacy": grade,
                "legacy_rule": rule.id if first is True else None,
                "check": check,
                "expected_state": target,
                "state": row["status"],
            }
        )
    matching = lambda r: r["legacy"] == r["expected_legacy"]
    positives = [r for r in rows if r["truth"]]
    pairs = list(zip(rows[::2], rows[1::2], strict=True))
    result = {
        "dataset": "synthetic-paired-v1",
        "manifest": manifest,
        "model": MODEL,
        "matrix": VERSION,
        "calls": len(records),
        "statuses": Counter(r["result"]["status"] for r in records),
        "first_round": summarize(rows),
        "by_feature": {
            k: summarize([r for r in rows if r["feature"] == k])
            for k in sorted(reference["hazards"])
        },
        "pairs_both_correct": sum(
            a["outcome"] == "TN" and b["outcome"] == "TP" for a, b in pairs
        ),
        "same_pipeline_output": sum(r["same_pipeline_output"] for r in rows),
        "stable": reference["consistent"],
        "stable_decisive": sum(
            r["repeatable"] and r["answers"][0] != "unclear" for r in rows
        ),
        "stable_wrong": sum(
            r["repeatable"] and r["outcome"] in ("FN", "FP") for r in rows
        ),
        "legacy_match": sum(map(matching, rows)),
        "legacy_match_positive": sum(map(matching, positives)),
        "legacy_by_grade": {
            g: [
                sum(matching(r) for r in rows if r["expected_legacy"] == g),
                sum(r["expected_legacy"] == g for r in rows),
            ]
            for g in ["high", "medium", "low", "none"]
        },
        "state_match": reference["matched"],
        "expected_states": Counter(str(r["expected_state"]) for r in rows),
        "extra_rounds": [
            summarize(
                [{"outcome": classify(r["truth"], r["answers"][n])} for r in rows]
            )
            for n in (1, 2)
        ],
        "rows": rows,
    }
    if result["stable"] != sum(r["repeatable"] for r in rows) or result[
        "state_match"
    ] != sum(r["expected_state"] == r["state"] for r in rows):
        raise ValueError("Evaluation mismatch")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    root = parser.parse_args().root
    out = report(root)
    (root / "results.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
    print(json.dumps({k: v for k, v in out.items() if k != "rows"}, indent=2))
