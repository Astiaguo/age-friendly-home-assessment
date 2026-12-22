from itertools import product
from random import Random

from fastapi.testclient import TestClient

from src.allocation import AllocationRequest, Task, allocate
from src.mobile import app

client = TestClient(app)
url = "/api/v2/allocation"


def test_split_and_boundaries():
    jobs = [
        {"id": k, "level": g, "price": p, "ready": True}
        for k, g, p in [
            ("bar", 3, 450),
            ("mat", 2, 100),
            ("light", 1, 50),
            ("drain", 1, 800),
        ]
    ]
    jobs.extend(
        [
            {"id": "unknown", "level": 2, "price": None, "ready": True},
            {"id": "skip", "level": 2, "price": 0, "ready": False},
        ]
    )
    result = client.post(url, json={"limit": 600, "jobs": jobs}).json()
    assert result["cases"][1] == {
        "percent": 100,
        "reserved_cents": 0,
        "urgent_gap_cents": 0,
        "pending_urgent": [],
        "pending_locks": [],
        "required_gap_cents": 0,
        "protected": [],
        "ids": ["bar", "mat", "light"],
        "deferred": ["drain"],
        "total_cents": 60000,
        "remaining_cents": 0,
    }
    assert result["unpriced"] == ["unknown"] and result["excluded"] == ["skip"]
    assert result["cases"][2]["ids"] == ["bar"]
    for b in (0, 600, 1400, 5000, 20000, 25000, None):
        response = client.post(url, json={"limit": b, "jobs": jobs})
        assert response.status_code == 200
        assert (
            response.json()["cases"][1]["total_cents"]
            == min(b if b is not None else 1400, 1400) * 100
        )
    for bad in [jobs + jobs[:1], [dict(jobs[0], level=4)], [dict(jobs[0], price=-1)]]:
        assert client.post(url, json={"limit": 600, "jobs": bad}).status_code == 422


def test_compare_all_subsets():
    rng = Random(61)
    for _ in range(60):
        jobs = [
            Task(
                id=str(i),
                level=rng.randint(1, 3),
                price=rng.randint(0, 30),
                ready=True,
                need=rng.randrange(3),
                first=rng.choice([True, False]),
            )
            for i in range(7)
        ]
        b = rng.randrange(100)
        data = AllocationRequest(limit=b, jobs=jobs)
        for case in allocate(data).cases:

            def score(group, percent=case.percent):
                return (
                    *(
                        sum(
                            j.level == g and j.first == f and j.need == n for j in group
                        )
                        for g in (3, 2, 1)
                        for f in (True, False)
                        for n in (2, 1, 0)
                    ),
                    -sum(j.price * percent for j in group),
                )

            groups = (
                [j for j, use in zip(jobs, mask) if use]
                for mask in product((True, False), repeat=len(jobs))
            )
            if sum(j.price for j in jobs if j.level == 3) * case.percent > b * 100:
                groups = (
                    g for g in groups if all(j.level == 3 or not j.price for j in g)
                )
            best = max(s for s in map(score, groups) if -s[-1] <= b * 100)
            assert score([j for j in jobs if j.id in case.ids]) == best


def test_same_grade_preference_and_room_order():
    for rooms in (["bedroom", "bathroom"], ["bathroom", "bedroom"]):
        jobs = [
            Task(id=f"s{i}", level=3, price=200, ready=True, tie=f"T10-{room}")
            for i, room in enumerate(rooms)
        ]

        def chosen(jobs=jobs):
            return allocate(AllocationRequest(limit=200, jobs=jobs)).cases[1].ids

        assert chosen() == [jobs[rooms.index("bathroom")].id]
        preferred = jobs[rooms.index("bedroom")]
        preferred.first = True
        assert chosen() == [preferred.id]
        preferred.level = 2
        assert chosen() != [preferred.id]


def test_urgent_protection_and_release():
    jobs = [
        Task(id=k, level=g, price=p, ready=True)
        for k, g, p in [("urgent", 3, 800), ("lamp", 1, 200), ("free", 1, 0)]
    ]

    def run(limit):
        return allocate(AllocationRequest(limit=limit, jobs=jobs)).cases

    cheap, base, high = run(600)
    assert cheap.ids == ["urgent", "free"]
    assert base.ids == ["free"] and base.protected == ["lamp"]
    assert base.reserved_cents == 60000 and base.urgent_gap_cents == 20000
    assert high.urgent_gap_cents == 44000
    assert not run(800)[1].reserved_cents
    assert run(1000)[1].ids == ["urgent", "free", "lamp"]
    jobs.append(Task(id="rail", level=3, price=300, ready=True))
    partial = run(600)[1]
    assert partial.ids == ["rail", "free"] and partial.reserved_cents == 30000
    assert partial.urgent_gap_cents == 50000
    jobs[-1].ready = False
    assert run(1000)[1].pending_urgent == ["rail"]
    jobs[-1].price = None
    assert run(1000)[1].protected == ["lamp"]
    assert not run(None)[1].protected


def test_locks_do_not_change_grades_or_spend_emergency_reserve():
    tasks = [
        Task(id="urgent", level=3, price=200, ready=True),
        Task(id="ordinary", level=2, price=50, ready=True),
        Task(id="locked", level=1, price=600, ready=True, locked=True),
        Task(id="free", level=1, price=0, ready=True),
    ]

    def run(cap):
        return allocate(AllocationRequest(limit=cap, jobs=tasks)).cases

    low, base, high = run(800)
    assert low.ids == ["urgent", "locked", "ordinary", "free"]
    assert base.ids == ["urgent", "locked", "free"]
    assert high.ids == ["urgent", "free"]
    assert high.required_gap_cents == 24000 and high.reserved_cents == 54000
    assert run(100)[1].ids == ["free"]
    tasks[2].price = None
    pending = run(800)[1]
    assert pending.pending_locks == ["locked"] and pending.ids == ["urgent", "free"]
    tasks[2].locked = False
    assert run(800)[1].ids == ["urgent", "ordinary", "free"]
