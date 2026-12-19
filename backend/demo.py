"""Synthetic handover benchmark. No images, API keys or network required."""

import json
from typing import get_args
from uuid import UUID

from src.api import assess, replay
from src.schemas import Hazard, Request


def example(budget):
    facts = [
        {"fact_id": f"demo-{i}", "hazard": h, "observed": True, "confidence": 1.0}
        for i, h in enumerate(get_args(Hazard))
    ]
    return Request(
        room="bathroom",
        budget=budget,
        conditions=["fall_risk"],
        use_reference=True,
        mock={"facts": facts},
    )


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
