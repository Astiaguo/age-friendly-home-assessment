"""Stateless allocation of independent, already graded household tasks."""

from typing import Annotated

from pydantic import Field, model_validator

from .schemas import Model

Yuan = Annotated[int, Field(ge=0, le=99_999_999)]


class Task(Model):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,96}$")
    level: int = Field(ge=1, le=3)
    price: Yuan | None
    ready: bool
    need: int = Field(default=0, ge=0, le=2)
    locked: bool = False
    first: bool = False
    tie: str = Field(default="", max_length=96)


class AllocationRequest(Model):
    limit: Yuan | None
    jobs: list[Task] = Field(max_length=1100)

    @model_validator(mode="after")
    def no_duplicates(self):
        if len({j.id for j in self.jobs}) != len(self.jobs):
            raise ValueError("Duplicate task")
        return self


class Scenario(Model):
    percent: int
    ids: list[str]
    total_cents: int
    remaining_cents: int | None
    deferred: list[str]
    protected: list[str]  # otherwise eligible, paid, non-urgent tasks held back
    reserved_cents: int
    urgent_gap_cents: int
    pending_urgent: list[str]
    required_gap_cents: int
    pending_locks: list[str]


class Allocation(Model):
    cases: list[Scenario]
    unpriced: list[str]
    excluded: list[str]


def allocate(data: AllocationRequest) -> Allocation:
    """Fund urgent tasks, then household locks, then ordinary tasks by grade, preference and need.

    For fixed k in a grade/preference/need group, no other k tasks cost less. Taking the largest
    affordable k therefore preserves maximal capacity for subsequent grades.
    Only applies to independent tasks; shared equipment is merged upstream.
    """
    jobs = sorted(
        (j for j in data.jobs if j.ready and j.price is not None),
        key=lambda j: (
            j.level != 3,
            not j.locked,
            -j.level,
            not j.first,
            -j.need,
            j.price,
            j.tie or j.id,
            j.id,
        ),
    )
    cap = None if data.limit is None else data.limit * 100
    urgent = [j for j in data.jobs if j.level == 3]
    pending = sorted(j.id for j in urgent if not j.ready or j.price is None)
    locks = [j for j in data.jobs if j.locked and j.level != 3]
    pending_locks = sorted(j.id for j in locks if not j.ready or j.price is None)
    lock_cost = sum(j.price for j in locks if j.ready and j.price is not None)
    cases = []
    for percent in (70, 100, 130):
        spent = 0
        required = sum(j.price for j in jobs if j.level == 3) * percent
        gap = max(0, required - cap) if cap is not None else 0
        required_gap = (
            max(0, required + lock_cost * percent - cap) if cap is not None else 0
        )
        urgent_hold = cap is not None and (gap > 0 or bool(pending))
        hold = urgent_hold or (
            cap is not None and (required_gap > 0 or bool(pending_locks))
        )
        protected = []
        chosen, deferred = [], []
        for job in jobs:
            cost = job.price * percent
            if hold and job.level < 3 and (urgent_hold or not job.locked) and cost:
                protected.append(job.id)
                deferred.append(job.id)
                continue
            if cap is not None and spent + cost > cap:
                deferred.append(job.id)
                continue
            chosen.append(job.id)
            spent += cost
        cases.append(
            Scenario(
                percent=percent,
                ids=chosen,
                total_cents=spent,
                remaining_cents=None if cap is None else cap - spent,
                deferred=deferred,
                protected=protected,
                reserved_cents=cap - spent if hold else 0,
                urgent_gap_cents=gap,
                pending_urgent=pending,
                required_gap_cents=required_gap,
                pending_locks=pending_locks,
            )
        )
    return Allocation(
        cases=cases,
        unpriced=sorted(j.id for j in data.jobs if j.price is None),
        excluded=sorted(j.id for j in data.jobs if j.price is not None and not j.ready),
    )
