from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ROOT = Path(__file__).resolve().parents[1]
Hazard = Literal[
    "no_toilet_grab_bar",
    "no_shower_grab_bar",
    "no_shower_anti_slip_mat",
    "door_threshold",
    "poor_night_lighting",
    "floor_clutter",
]
Level = Literal["high", "medium", "low"]
Condition = Literal[
    "independent",
    "cane",
    "wheelchair",
    "walker",
    "fall_risk",
    "low_vision",
    "night_waking",
]
Money = Annotated[int, Field(ge=0)]  # whole CNY input, integer cents internally


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Fact(Model):
    fact_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,40}$")
    hazard: Hazard
    observed: bool | Literal["unclear"]
    confidence: float = Field(ge=0, le=1)


class Observations(Model):
    facts: list[Fact] = Field(max_length=6)

    @model_validator(mode="after")
    def unique(self):
        for key in ("hazard", "fact_id"):
            if len({getattr(f, key) for f in self.facts}) != len(self.facts):
                raise ValueError(f"duplicate {key}")
        return self


class Request(Model):
    room: Literal["bathroom", "kitchen", "bedroom", "hallway"]
    conditions: list[Condition] = []
    text: str = Field(default="", max_length=2000)
    budget: Money
    quotes: dict[Hazard, Money] = {}
    use_reference: bool = False
    enforce_p0: bool = False
    mock: Observations | None = None
    image_base64: str | None = Field(default=None, max_length=8000000)

    @model_validator(mode="after")
    def input_source(self):
        if self.image_base64 is not None and self.mock is not None:
            raise ValueError("choose image or mock")
        if not (self.image_base64 or self.mock or self.text.strip()):
            raise ValueError("provide image, mock observations or text")
        return self


class Rule(Model):
    id: str
    hazard: Hazard
    hazard_zh: str
    conditions_any: list[Condition]
    level: Level
    is_mandatory_p0: bool
    suggestion: str
    source: str
    version: str
    updated: str


class Finding(Rule):
    fact_id: str
    confidence: float


class Option(Model):
    name: str
    price: Money | None
    quote_required: bool = False


class Item(Model):
    hazard: Hazard
    name: str
    cost: float | None
    level: Level
    mandatory: bool
    priority: Literal["P0", "P1", "P2"]
    sensitivity: Literal["robust", "budget_sensitive", "deferred"]
    reason: Literal["selected", "quote_required", "over_budget", "baseline_unfunded"]


class Plan(Model):
    total: float
    coverage: tuple[int, int, int]
    baseline_funded: bool
    items: list[Item]
    scenarios: dict[str, list[Hazard]]
