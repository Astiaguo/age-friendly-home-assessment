"""Experimental same-image, one-question-per-call ablation. No provider selection here."""

from src.guided import hazards


def split_photo(photo, inspect):
    keys = [photo.focus] if photo.focus else hazards(photo.room)
    answers = dict.fromkeys(keys, "unclear")
    parts = {}
    for key in keys:
        if key == "poor_night_lighting":
            continue
        part = inspect(photo.model_copy(update={"focus": key}))
        parts[key] = part
        if part["status"] != "review":
            continue
        answer = part["answers"].get(key, "unclear")
        # Reusing an overview does not make it a dedicated entrance shot.
        if key == "door_threshold" and not photo.focus and answer is False:
            continue
        answers[key] = answer
    return {
        "status": "review"
        if any(p["status"] == "review" for p in parts.values())
        else "fallback",
        "answers": answers,
        "parts": parts,
    }


def score(records, labels):
    """One decision per labelled photo-feature pair. Repeats only measure stability."""
    from .score_synthetic import classify, summarize

    runs = {}
    for record in records:
        key = record["id"], record["round"]
        if key in runs:
            raise ValueError("duplicate run")
        runs[key] = record
    if set(runs) != {(i, n) for i in labels for n in (1, 2, 3)}:
        raise ValueError("expected exactly three rounds per image")
    rows = []
    stable = answered = 0
    for i, truth in labels.items():
        group = [runs[i, n] for n in (1, 2, 3)]
        if len({(r["sha256"], r["room"], r["focus"]) for r in group}) != 1:
            raise ValueError("changed photo or task")
        predictions = [
            r["result"].get("answers", {}) if r["result"]["status"] == "review" else {}
            for r in group
        ]
        answered += any(type(v) is bool for v in predictions[0].values())
        stable += (
            bool(predictions[0]) and predictions[0] == predictions[1] == predictions[2]
        )
        for k, t in truth.items():
            if (
                type(t) is not bool
                or k not in hazards(group[0]["room"])
                or k == "poor_night_lighting"
                or group[0]["focus"] not in (None, k)
            ):
                raise ValueError("invalid reference")
            values = [p.get(k, "unclear") for p in predictions]
            if any(type(v) is not bool and v != "unclear" for v in values):
                raise ValueError("invalid prediction")
            rows.append(
                {
                    "id": i,
                    "feature": k,
                    "truth": t,
                    "answers": values,
                    "outcome": classify(t, values[0]),
                }
            )
    return {
        "images": len(labels),
        "answered": answered,
        "stable": stable,
        "stable_decisive": sum(
            type(r["answers"][0]) is bool and len(set(r["answers"])) == 1 for r in rows
        ),
        "first_round": summarize(rows),
        "rows": rows,
    }
