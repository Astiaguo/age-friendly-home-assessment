import pytest

from eval import ablation


@pytest.mark.parametrize("arm", ["C", "D", "E"])
def test_trial(monkeypatch, arm):
    calls = []

    def ask(client, image, prompt, fields):
        calls.append(prompt)
        assert image == "fixed"
        if fields == ablation.OBJECTS:
            return {"mat": "yes"}
        assert "poor_night_lighting" not in fields
        return {k: "yes" if k.startswith("no_") else "no" for k in fields}

    monkeypatch.setattr(ablation, "request", ask)
    result = ablation.trial(None, "fixed", "bathroom", None, arm)
    assert len(calls) == (2 if arm == "D" else 1)
    assert ('"mat": "yes"' in calls[-1]) == (arm == "D")
    assert (ablation.EXAMPLES in calls[-1]) == (arm == "E")
    assert result["answers"]["no_shower_grab_bar"] is True
    assert result["answers"]["door_threshold"] == "unclear"
    assert ablation.trial(None, "fixed", "hallway", "door_threshold", arm)[
        "answers"
    ] == {"door_threshold": False}
