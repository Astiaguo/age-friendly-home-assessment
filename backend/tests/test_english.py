from src.family import Note, extract_note


def test_english_review_candidates():
    notes = extract_note(Note(room="bathroom", text=(
        "No grab bar by the toilet, non-slip tiles, standing water. "
        "No night light, shower grab bar, no threshold, clutter on the floor."
    )))
    assert [(x.feature, x.value) for x in notes["candidates"]] == [
        ("no_toilet_grab_bar", True), ("anti_slip_tile", True),
        ("standing_water", True), ("missing_night_light", True),
        ("no_shower_grab_bar", False), ("door_threshold", False),
        ("floor_clutter", True),
    ]


def test_uncertain_or_wrong_room():
    notes = extract_note(Note(room="bedroom", text=(
        "No shower grab bar. Maybe no night light. No longer slippery. No threshold?"
    )))
    assert notes["candidates"] == [] and notes["skipped"] == 4
