"""Synthetic handover benchmark. No images, API keys or network required."""

import json
from uuid import UUID

from src.api import assess, replay
from src.example import example

if __name__ == "__main__":
    for budget in (300, 400):
        report = assess(example(budget))
        entry = replay(UUID(report["trace_id"]))
        assert entry["final_report"] == report
        print(json.dumps(report, indent=2, ensure_ascii=False))
        plan = report["plan"]
        print(
            f"Synthetic | budget={budget} total={plan['total']} coverage={plan['coverage']} replay=OK"
        )
