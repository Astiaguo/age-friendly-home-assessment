import pytest
from pydantic import ValidationError

from demo import example
from src.perception import perceive
from src.schemas import Fact, Request


@pytest.mark.parametrize(
    "changes",
    [
        {"confidence": 1.1},
        {"observed": "true"},
        {"level": "high"},
        {"hazard": "unknown"},
    ],
)
def test_invalid(changes):
    with pytest.raises(ValidationError):
        Fact(**(example(0).mock.facts[0].model_dump() | changes))


@pytest.mark.parametrize(
    "change",
    [
        {"budget": -1},
        {"budget": True},
        {"image_base64": "abc"},
        {"conditions": ["other"]},
        {"quotes": {"floor_clutter": -1}},
    ],
)
def test_request(change):
    with pytest.raises(ValidationError):
        Request(**(example(0).model_dump() | change))


@pytest.mark.parametrize("invalid", ["bad JSON", '{"facts":[{}]}'])
def test_retry(invalid):
    calls = []

    def model(feedback):
        calls.append(feedback)
        return invalid if not feedback else example(0).mock.model_dump_json()

    result, retries, outputs = perceive(model)
    assert retries == 1 and len(outputs) == len(calls) == 2
    assert "type" in calls[1] and result == example(0).mock


def test_fallback():
    assert perceive(lambda _: "invalid")[:2] == (None, 1)
