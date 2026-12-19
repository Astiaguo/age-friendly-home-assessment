from itertools import product

import yaml
from pydantic import TypeAdapter

from .schemas import ROOT, Finding, Hazard, Item, Option, Plan, Request

CATALOG = TypeAdapter(dict[Hazard, list[Option]]).validate_python(
    yaml.safe_load((ROOT / "data/cost_catalog.yaml").read_text())
)
LEVELS = ("high", "medium", "low")


def coverage(selected):
    return tuple(sum(f.level == level for f, _ in selected) for level in LEVELS)


def solve(groups, budget, enforce, percent):
    # Each group contributes at most one solution. Prices in yuan * percent = cents.
    choices = []
    for finding, options in groups:
        available = [(finding, o) for o in options]
        if not (enforce and finding.is_mandatory_p0):
            available.append(None)
        choices.append(available)

    best, score = [], None
    for combination in product(*choices):
        selected = [pair for pair in combination if pair]
        cents = sum(o.price * percent for _, o in selected)
        if cents > budget * 100:
            continue
        key = (*coverage(selected), -cents)
        if score is None or key > score:
            best, score = selected, key
    return {f.hazard: o for f, o in best}, score is not None


def optimize(findings: list[Finding], request: Request, catalog=CATALOG) -> Plan:
    groups = []
    for f in findings:
        options = catalog[f.hazard]
        if f.hazard in request.quotes:
            options = [Option(name=options[0].name, price=request.quotes[f.hazard])]
        eligible = [
            o
            for o in options
            if o.price is not None and (not o.quote_required or request.use_reference)
        ]
        groups.append((f, eligible))

    runs = {
        p: solve(groups, request.budget, request.enforce_p0, p) for p in (70, 100, 130)
    }
    chosen, feasible = runs[100]
    items = []
    for f, options in groups:
        h = f.hazard
        count = sum(h in plan for plan, _ in runs.values())
        tag = "robust" if count == 3 else "budget_sensitive" if count else "deferred"
        if h in chosen:
            option = chosen[h]
            priority = "P0" if f.is_mandatory_p0 else "P1"
            reason = "selected"
        else:
            option = min(options, key=lambda o: o.price) if options else catalog[h][0]
            priority = "P2"
            reason = "over_budget" if feasible else "baseline_unfunded"
            if not options:
                reason = "quote_required"
        items.append(
            Item(
                hazard=h,
                name=option.name,
                cost=option.price,
                level=f.level,
                mandatory=f.is_mandatory_p0,
                priority=priority,
                sensitivity=tag,
                reason=reason,
            )
        )
    return Plan(
        total=sum(o.price for o in chosen.values()),
        coverage=coverage(
            [(f, chosen[f.hazard]) for f in findings if f.hazard in chosen]
        ),
        baseline_funded=all(f.hazard in chosen for f in findings if f.is_mandatory_p0),
        items=sorted(items, key=lambda i: i.priority),
        scenarios={str(p): list(plan) for p, (plan, _) in runs.items()},
    )
