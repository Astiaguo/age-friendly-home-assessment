"""Private holdout evaluation. Run from backend with python -m eval.local."""

import base64
import json
import random
from collections import Counter, defaultdict
from typing import Literal

from pydantic import Field, TypeAdapter

from src.guided import Room, hazards
from src.image_qc import inspect_image
from src.local_vision import MODEL, QUESTIONS
from src.matrix import VERSION, evaluate
from src.mobile import Resident, Space
from src.schemas import ROOT, Model
from src.visual import observe


class Case(Model):
    household: str
    photo: str
    room: Room
    split: Literal["development", "test"]
    labels: dict[str, bool | Literal["occluded", "unknown"]]
    corrections: dict[str, bool] = Field(default_factory=dict)
    grades: dict[str, int | str] = Field(default_factory=dict)
    conditions: list[str] = Field(default_factory=lambda: ["independent"])


def predict(case):
    root = (ROOT / "private_photos").resolve()
    path = (root / case.photo).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Private photo path required")
    image, error, _ = inspect_image(base64.b64encode(path.read_bytes()))
    if error:
        raise ValueError("Photo rejected by quality check")
    result = observe(image, case.room, hazards(case.room), local=True)
    if result["status"] != "review":
        raise RuntimeError("Local model unavailable")
    return result["answers"]


def rate(n, d):
    return n / d if d else None


def measure(cases, run=predict):
    photos = set()
    splits = {}
    for case in cases:
        path = (ROOT / "private_photos" / case.photo).resolve()
        if path in photos:
            raise ValueError("Duplicate photo path")
        photos.add(path)
        if splits.setdefault(case.household, case.split) != case.split:
            raise ValueError("Household leakage")
        if (
            not case.labels
            or case.labels.keys() - (QUESTIONS.keys() & set(hazards(case.room)))
            or case.corrections.keys() - case.labels.keys()
        ):
            raise ValueError("Unsupported labels")
    tests = [c for c in cases if c.split == "test"]
    rng = random.Random(64)
    results = [[] for c in tests]
    for _ in range(3):
        for i in rng.sample(range(len(tests)), len(tests)):
            results[i].append(run(tests[i]))
    counts = defaultdict(Counter)
    matched = graded = consistent = 0
    for case, passes in zip(tests, results):
        first = passes[0]
        consistent += bool(first) and first == passes[1] == passes[2]
        if case.grades:
            space = Space(id="case", room=case.room, source="vision", answers=first)
            person = Resident(id="p", revision=1, conditions=case.conditions)
            statuses = {r["id"]: r["status"] for r in evaluate(space, person, {})}
            for key, truth in case.grades.items():
                if key not in statuses or truth not in (0, 1, 2, 3, "NA", "Q", "U"):
                    raise ValueError("Invalid grade")
                graded += 1
                matched += statuses[key] == truth
        for key, truth in case.labels.items():
            row = counts[key]
            values = [p.get(key, "unclear") for p in passes]
            value = values[0]
            row["n"] += 1
            row["repeat"] += all(key in p for p in passes) and len(set(values)) == 1
            row["abstain"] += value == "unclear"
            if key in case.corrections:
                row["reviewed"] += 1
                row["changed"] += value != case.corrections[key]
            if isinstance(truth, str):
                row[truth] += 1
                row["unsupported"] += value != "unclear"
            elif value == "unclear":
                row["missed_positive" if truth else "unknown_negative"] += 1
            else:
                row[("T" if truth == value else "F") + ("P" if value else "N")] += 1
    metrics = {}
    for key, r in counts.items():
        metrics[key] = dict(
            r,
            TP=r["TP"],
            TN=r["TN"],
            FP=r["FP"],
            FN=r["FN"],
            precision=rate(r["TP"], r["TP"] + r["FP"]),
            recall=rate(r["TP"], r["TP"] + r["FN"]),
            operational_recall=rate(r["TP"], r["TP"] + r["FN"] + r["missed_positive"]),
            false_positive_rate=rate(r["FP"], r["FP"] + r["TN"]),
            operational_false_positive_rate=rate(
                r["FP"], r["FP"] + r["TN"] + r["unknown_negative"]
            ),
            abstention=rate(r["abstain"], r["n"]),
            repeatability=rate(r["repeat"], r["n"]),
            correction_rate=rate(r["changed"], r["reviewed"]),
        )
    return {
        "samples": len(tests),
        "hazards": metrics,
        "graded": graded,
        "matched": matched,
        "grade_agreement": rate(matched, graded),
        "consistent": consistent,
        "repeatability": rate(consistent, len(tests)),
    }


if __name__ == "__main__":
    path = ROOT / "private_photos" / "cases.json"
    if not path.exists():
        raise SystemExit("未提供私有标注集，未运行模型。")
    cases = TypeAdapter(list[Case]).validate_json(path.read_bytes())
    print(json.dumps(dict(model=MODEL, matrix=VERSION, **measure(cases)), indent=2))
