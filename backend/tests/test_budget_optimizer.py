import pytest

from demo import example
from src.budget_optimizer import CATALOG, LEVELS, optimize
from src.rule_engine import apply
from src.schemas import Option


def run(budget, catalog=CATALOG, **kwargs):
    req = example(budget).model_copy(update=kwargs)
    return optimize(apply(req, req.mock)[1], req, catalog)


@pytest.mark.parametrize(
    "budget,total,coverage", [(300, 195, (2, 2, 0)), (400, 355, (3, 2, 0))]
)
def test_benchmarks(budget, total, coverage):
    plan = run(budget)
    assert (plan.total, plan.coverage) == (total, coverage)
    assert set(plan.scenarios["100"]) == {
        "door_threshold",
        "floor_clutter",
        "poor_night_lighting",
        "no_shower_anti_slip_mat",
    } | ({"no_shower_grab_bar"} if budget == 400 else set())


def test_sensitivity():
    tags = {i.hazard: i.sensitivity for i in run(300).items}
    assert tags["door_threshold"] == tags["no_shower_anti_slip_mat"] == "robust"
    assert tags["no_shower_grab_bar"] == "budget_sensitive"
    assert tags["no_toilet_grab_bar"] == "deferred"


def test_baseline():
    assert not run(159, enforce_p0=True).baseline_funded
    assert not run(159, enforce_p0=True).scenarios["100"]
    assert run(160, enforce_p0=True).baseline_funded
    assert run(0).scenarios["100"] == ["floor_clutter"]


def test_quote():
    h = "no_toilet_grab_bar"
    plan = run(600, use_reference=False)
    assert next(i for i in plan.items if i.hazard == h).reason == "quote_required"
    assert h in run(600, use_reference=False, quotes={h: 200}).scenarios["100"]


def test_exclusive():
    cat = dict(
        CATALOG,
        door_threshold=[Option(name="A", price=120), Option(name="B", price=100)],
    )
    plan = run(1000, cat)
    assert plan.coverage == (4, 2, 0)
    assert plan.total == 515
    assert next(i for i in plan.items if i.hazard == "door_threshold").name == "B"


def test_exact_matches_greedy():
    items = run(600).items
    for budget in range(0, 551, 5):
        remaining, selected = budget, set()
        for item in sorted(items, key=lambda i: (LEVELS.index(i.level), i.cost)):
            if item.cost <= remaining:
                selected.add(item.hazard)
                remaining -= item.cost
        assert selected == set(run(budget).scenarios["100"])
