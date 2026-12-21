"""Local-only, pre-labelled synthetic regression experiment, not a field benchmark."""

import argparse
import base64
import hashlib
import json
import random
from pathlib import Path

from src.image_qc import inspect_image
from src.local_vision import MODEL, analyze


def digest(data):
    return hashlib.sha256(data).hexdigest()


def load(root):
    manifest = (root / "cases.json").read_bytes()
    cases = json.loads(manifest)
    if len(cases) != 24 or len({c["photo"] for c in cases}) != 24:
        raise ValueError("Expected 24 distinct fixtures")
    inputs = {}
    for i, c in enumerate(cases, 1):
        name = c["photo"]
        if name != f"images/{i:02d}.png" or len(c["labels"]) != 1:
            raise ValueError("Unexpected fixture")
        data = (root / name).read_bytes()
        inputs[name] = (digest(data), data)
    if len({h for h, _ in inputs.values()}) != 24:
        raise ValueError("Duplicate fixture")
    return cases, inputs, digest(manifest)


def order(cases):
    rng = random.Random(64)
    for n in range(1, 4):
        for c in rng.sample(cases, len(cases)):
            yield n, c


def collect(root):
    cases, inputs, manifest = load(root)
    log = root / "predictions.jsonl"
    with log.open("x", encoding="utf8") as out:
        for step, (n, case) in enumerate(order(cases), 1):
            name = case["photo"]
            checksum, data = inputs[name]
            key = next(iter(case["labels"]))
            encoded, error, qc = inspect_image(base64.b64encode(data))
            result = (
                {"status": "retake"} if error else analyze(encoded, case["room"], [key])
            )
            entry = {
                "round": n,
                "photo": name,
                "key": key,
                "sha256": checksum,
                "manifest": manifest,
                "model": MODEL,
                "qc": qc,
                "result": result,
            }
            print(json.dumps(entry, ensure_ascii=False), file=out, flush=True)
            print(step, name, result.get("status"), result.get("answers"), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    collect(parser.parse_args().root)
