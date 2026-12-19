"""First pass measures quality. Three independent passes measure repeatability."""

import base64
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Literal

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.api import assess
from src.schemas import ROOT, Condition, Hazard, Level, Model, Request


class Label(Model):
    present: bool
    level: Level | None


class Sample(Model):
    photo: str
    room: Literal["bathroom", "kitchen", "bedroom", "hallway"]
    conditions: list[Condition]
    labels: dict[Hazard, Label]


def ratio(n, d):
    return n / d if d else None


def predict(sample):
    root = (ROOT / "private_photos").resolve()
    path = (root / sample.photo).resolve()
    if not path.is_relative_to(root):
        raise ValueError("photo outside private_photos")
    image = base64.b64encode(path.read_bytes()).decode()
    return assess(
        Request(
            room=sample.room, conditions=sample.conditions, image_base64=image, budget=0
        )
    )


def conclusion(report):
    facts = {
        f["hazard"]: f["observed"] if f["confidence"] >= 0.8 else "unclear"
        for f in report["facts"]
    }
    levels = {f["hazard"]: f["level"] for f in report["findings"]}
    return report["status"], facts, levels


def evaluate(samples, run=predict):
    counts = defaultdict(lambda: {"TP": 0, "FP": 0, "FN": 0, "TN": 0, "abstained": 0})
    correct = total = consistent = 0
    for sample in samples:
        if not sample.labels:
            raise ValueError("missing labels")
        passes = [conclusion(run(sample)) for _ in range(3)]
        status, facts, levels = passes[0]
        consistent += status == "ok" and passes[0] == passes[1] == passes[2]
        for h, label in sample.labels.items():
            row = counts[h]
            observed = facts.get(h, "unclear")
            total += 1
            if observed == "unclear":
                row["abstained"] += 1
                # A missed positive still counts against operational recall.
                if label.present:
                    row["FN"] += 1
                continue
            row[
                ("T" if observed == label.present else "F") + ("P" if observed else "N")
            ] += 1
            correct += levels.get(h) == label.level
    for row in counts.values():
        row["precision"] = ratio(row["TP"], row["TP"] + row["FP"])
        row["recall"] = ratio(row["TP"], row["TP"] + row["FN"])
    return {
        "samples": len(samples),
        "hazards": dict(counts),
        "grade_agreement": ratio(correct, total),
        "repeatability": ratio(consistent, len(samples)),
    }


if __name__ == "__main__":
    path = ROOT / "data/eval_samples.json"
    if not path.exists():
        path = ROOT / "data/eval_samples_template.json"
    samples = [Sample(**s) for s in json.loads(path.read_text())["samples"]]
    if not samples:
        print("Pending real-world evaluation run")
    else:
        result = json.dumps(evaluate(samples), indent=2)
        (ROOT / "logs/evaluation.json").write_text(result)
        print(result)
