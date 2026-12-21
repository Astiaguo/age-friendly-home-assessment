import pytest

from eval.split import score, split_photo
from src.guided import Photo


def test_abstention_and_stability():
    records = [
        {
            "id": "a",
            "round": n,
            "room": "bedroom",
            "focus": None,
            "sha256": "abc",
            "result": {"status": "review", "answers": {"floor_clutter": "unclear"}},
        }
        for n in range(1, 4)
    ]
    labels = {"a": {"floor_clutter": True}}
    result = score(records, labels)
    assert result["stable"] == 1 and not result["stable_decisive"]
    assert result["first_round"]["operational_recall"] == 0
    assert result["first_round"]["precision"] is None
    with pytest.raises(ValueError):
        score(records[:-1], labels)


def test_split_isolates_targets():
    def fake(photo):
        assert photo.focus and photo.focus != "poor_night_lighting"
        return {"status": "review", "answers": {photo.focus: False}}

    result = split_photo(Photo(room="bathroom", image="x"), fake)
    assert len(result["parts"]) == 5
    assert result["answers"]["door_threshold"] == "unclear"
    assert result["answers"]["floor_clutter"] is False
