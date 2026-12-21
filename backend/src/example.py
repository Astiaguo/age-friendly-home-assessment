"""Shared six-hazard fixture for both the CLI and mobile demo."""

from typing import get_args

from .schemas import Condition, Hazard, Request


def example(budget: int, conditions: list[Condition] | None = None) -> Request:
    facts = [
        {"fact_id": f"demo-{i}", "hazard": h, "observed": True, "confidence": 1.0}
        for i, h in enumerate(get_args(Hazard))
    ]
    return Request(
        room="bathroom",
        budget=budget,
        conditions=["fall_risk"] if conditions is None else conditions,
        use_reference=True,
        mock={"facts": facts},
    )
