"""Local mobile API. Photos and guided assessments are not persisted."""

from typing import Annotated, Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import Field, model_validator

from .allocation import Allocation, AllocationRequest, allocate
from .example import example
from .family import Detail, Note, extract_note
from .guided import Answer, Room, hazards, router
from .matrix import evaluate
from .schemas import ROOT, Condition, Finding, Hazard, Model, Plan, Request
from .service import assess
from .visual import catalog

app = FastAPI(title="Age-Friendly Home | Local")


app.include_router(router)


@app.post("/api/v2/allocation")
def household_budget(data: AllocationRequest) -> Allocation:
    return allocate(data)


@app.post("/api/v2/family-note")
def family_note(note: Note):
    return extract_note(note)


class Profile(Model):
    conditions: list[Condition] = Field(min_length=1, max_length=6)
    budget: int = Field(ge=0, le=99_999_999)

    @model_validator(mode="after")
    def validate_profile(self):
        chosen = set(self.conditions)
        if (
            len(chosen) != len(self.conditions)
            or len(chosen & {"independent", "wheelchair", "cane", "walker"}) > 1
        ):
            raise ValueError(
                "Choose at most one mobility profile and avoid duplicate conditions"
            )
        return self


class Report(Model):
    trace_id: str
    findings: list[Finding]
    plan: Plan


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/v1/demo/assess", response_model=Report)
def bathroom(profile: Profile):
    request = example(profile.budget, profile.conditions)
    result = assess(request)
    plan = result["plan"]
    return Report(
        trace_id=result["trace_id"],
        findings=result["findings"],
        plan={**plan, "coverage": tuple(plan["coverage"])},
    )


class Guided(Profile):
    room: Room
    answers: dict[Hazard, Answer] | None = None
    sample_review: bool = False
    tile_confirmed: bool = False


class GuidedReport(Report):
    checks: list[dict] = Field(default_factory=list)
    pending: list[Hazard]
    source: str


@app.get("/api/v1/sample/{room}")
def sample(room: Room):
    keys = hazards(room)
    examples = {
        "bathroom": keys,
        "bedroom": ["floor_clutter", "poor_night_lighting"],
        "hallway": ["door_threshold", "poor_night_lighting"],
        "kitchen": ["floor_clutter", "door_threshold"],
    }
    return {h: h in examples[room] for h in keys}


@app.post("/api/v1/assessment")
def guided(profile: Guided) -> GuidedReport:
    keys = hazards(profile.room)
    demo = profile.answers is None
    if demo:
        answers = sample(profile.room)
    else:
        answers = profile.answers
        if set(answers) != set(keys):
            raise HTTPException(422, "Please review every applicable observation")
    source = "demo" if demo or profile.sample_review else "review"
    facts = [
        {
            "fact_id": f"{source}-{i}",
            "hazard": h,
            "observed": answers[h],
            "confidence": 0.0 if answers[h] == "unclear" else 1.0,
        }
        for i, h in enumerate(keys)
    ]
    request = Request(
        room=profile.room,
        conditions=profile.conditions,
        budget=profile.budget,
        use_reference=True,
        text="防滑砖" if profile.tile_confirmed and profile.room == "bathroom" else "",
        mock={"facts": facts},
    )
    result = assess(request, persist=False)
    plan = result["plan"]
    return GuidedReport(
        trace_id=result["trace_id"],
        findings=result["findings"],
        plan={**plan, "coverage": tuple(plan["coverage"])},
        pending=[h for h in keys if answers[h] == "unclear"],
        source=source,
    )


# A snapshot lives on the phone. Only reviewed observations enter this endpoint.
EntityId = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,40}$")]
Mode = Literal["live", "demo"]


class Space(Model):
    id: EntityId
    room: Room
    source: Literal["sample", "manual", "vision"]
    answers: dict[Hazard, Answer]
    visual: list[str] = Field(default_factory=list, max_length=32)
    details: dict[Detail, bool] = Field(default_factory=dict)

    @model_validator(mode="after")
    def valid_keys(self):
        if set(self.visual) - catalog(self.room).keys() or len(set(self.visual)) != len(
            self.visual
        ):
            raise ValueError("Invalid visual observations")
        if self.room != "bathroom" and "anti_slip_tile" in self.details:
            raise ValueError("Only shower tile evidence is supported")
        if self.answers.keys() - set(hazards(self.room)):
            raise ValueError("Observation outside room scope")
        return self


class Snapshot(Model):
    revision: int = Field(ge=1)
    mode: Mode
    spaces: list[Space] = Field(min_length=1, max_length=24)

    @model_validator(mode="after")
    def consistent(self):
        if len({s.id for s in self.spaces}) != len(self.spaces):
            raise ValueError("Duplicate space")
        if any((s.source == "sample") != (self.mode == "demo") for s in self.spaces):
            raise ValueError("Separate examples from personal observations")
        return self


class Resident(Model):
    difficulties: set[
        Literal["rise", "turn", "clearance", "reach", "fatigue", "contrast"]
    ] = Field(default_factory=set)
    activities: dict[EntityId, dict[str, str]] | None = None
    incidents: dict[EntityId, list[str]] = Field(default_factory=dict)
    id: EntityId
    revision: int = Field(ge=1)
    conditions: list[Condition]
    transfer: Literal["unknown", "independent", "support", "assisted"] = "unknown"
    balance: Literal["unknown", "steady", "unsteady"] = "unknown"
    care: Literal["unknown", "alone", "family", "helper"] = "unknown"

    @model_validator(mode="after")
    def valid_conditions(self):
        Profile(conditions=self.conditions, budget=0)
        return self


class HomeAssessment(Model):
    home: Snapshot
    resident: Resident
    # Only the original guided example uses separate room allowances.
    budgets: dict[EntityId, Annotated[int, Field(ge=0, le=99_999_999)]] | None = None

    @model_validator(mode="after")
    def validate_scope(self):
        rooms = {s.id for s in self.home.spaces}
        if self.budgets is not None and set(self.budgets) != rooms:
            raise ValueError("Supply one allowance per space")
        if self.resident.activities is None and self.budgets is None:
            raise ValueError("Supply activities or legacy room allowances")
        if self.resident.activities is None and self.resident.incidents:
            raise ValueError("Incidents require an activity assessment")
        if (set(self.resident.activities or {}) | set(self.resident.incidents)) - rooms:
            raise ValueError("Unknown space")
        return self


class MatrixReport(Model):
    trace_id: str
    checks: list[dict]


class HomeReport(Model):
    revision: int
    resident_id: EntityId
    resident_revision: int
    reports: dict[EntityId, MatrixReport | GuidedReport]


@app.post("/api/v2/assessment")
def evaluate_home(data: HomeAssessment) -> HomeReport:
    reports = {}
    personal = data.resident.activities
    for space in data.home.spaces:
        if personal is not None:
            reports[space.id] = MatrixReport(
                trace_id=str(uuid4()),
                checks=evaluate(space, data.resident, personal.get(space.id, {})),
            )
            continue
        assert data.budgets is not None
        answers = {
            key: space.answers.get(key, "unclear") for key in hazards(space.room)
        }
        reports[space.id] = guided(
            Guided(
                room=space.room,
                conditions=data.resident.conditions,
                budget=data.budgets[space.id],
                answers=answers,
                sample_review=data.home.mode == "demo",
                tile_confirmed=space.details.get("anti_slip_tile") is True
                and space.details.get("slippery") is False,
            )
        )
    return HomeReport(
        revision=data.home.revision,
        resident_id=data.resident.id,
        resident_revision=data.resident.revision,
        reports=reports,
    )


dist = ROOT.parent / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
