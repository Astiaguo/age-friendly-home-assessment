"""Personal activity checks. The client submits observations, never a grade."""

import json
from typing import Literal

from fastapi import HTTPException
from pydantic import TypeAdapter

from .schemas import ROOT, Model
from .visual import signals


class Rule(Model):
    title: str
    when: str
    focus: str
    options: dict[str, Literal[1, 2, 3]]
    basis: str
    source: str
    action: str


catalog = json.loads((ROOT / "rules/matrix.json").read_text())
RULES = TypeAdapter(dict[str, Rule]).validate_python(catalog["rules"])
VERSION = catalog["version"]
LINKS = {
    "T01": "floor_clutter",
    "T05": "door_threshold",
    "T10": "poor_night_lighting",
    "W02": "no_toilet_grab_bar",
    "W04": "no_shower_grab_bar",
    "W03": "no_shower_anti_slip_mat",
    "T03": "standing_water",
    "T04": "slippery",
}
LABELS = {
    "T01": "通道有阻挡",
    "T05": "入口有高差",
    "T10": "夜间照明不足",
    "W02": "马桶旁没有扶手",
    "W04": "淋浴区没有扶手",
    "W03": "淋浴区没有防滑垫",
    "T03": "有积水",
    "T04": "会打滑",
}
NEAR = "同一问题曾导致跌倒或险些跌倒，至今仍存在且下次无可靠替代"


def evaluate(space, person, choices):
    visual = signals(space.room, space.visual)
    tags = {}
    if set(person.conditions) & {"wheelchair", "walker", "cane"}:
        tags["行"] = "使用辅助器具"
    if person.transfer in ("support", "assisted"):
        tags["转"] = "起坐需要支撑或协助"
    if person.balance == "unsteady" or "fall_risk" in person.conditions:
        tags["稳"] = "转身不稳或有跌倒史"
    if "low_vision" in person.conditions:
        tags["感"] = "视力下降"
    if "night_waking" in person.conditions:
        tags["习"] = "经常夜起"
    if person.care == "alone":
        tags["助"] = "独居"
    rows = []
    sections = {"bathroom": "TW", "bedroom": "TR", "hallway": "TSY", "kitchen": "TK"}[
        space.room
    ]
    for key, rule in RULES.items():
        if key[0] not in sections:
            continue
        for ident in [key, key + "b"] if key == "W08" else [key]:
            title = rule.title + ({"W08": " · 便位", "W08b": " · 洗浴"}.get(ident, ""))
            hints = [v for t, v in tags.items() if t in rule.focus.split()[0]]
            # Additional device-specific checks only break ties for confirmed problems.
            if any(key in catalog["deviceFocus"].get(c, []) for c in person.conditions):
                hints.append("使用辅助器具")
            direct = [
                item["zh"]
                for code, item in catalog["difficulties"].items()
                if code in person.difficulties and key in item["rules"]
            ]
            if (
                person.transfer in ("support", "assisted")
                and key in catalog["difficulties"]["rise"]["rules"]
            ):
                direct.append("起坐需要支撑或协助")
            if (
                person.balance == "unsteady"
                and key in catalog["difficulties"]["turn"]["rules"]
            ):
                direct.append("转身不稳或有跌倒史")
            hints = list(dict.fromkeys(direct + hints))
            # Keep every affirmative observation, even if another fact drives grading.
            # A missing aid is observable independently of whether this resident needs it.
            field = LINKS.get(key)
            value = space.answers.get(field, space.details.get(field))
            if space.room == "bathroom" and key == "T04":
                value = None
            observed = {field: LABELS[key]} if value is True else {}
            if key == "T10" and space.details.get("missing_night_light"):
                observed["missing_night_light"] = "没有夜灯"
            if key == "W03" and space.details.get("slippery") is True:
                field = "slippery"
                value = True
                observed[field] = "湿区会打滑"
            fact = "、".join(observed.values())
            if not fact and value is False:
                fact = "已否认「" + LABELS[key] + "」"
            # A facility may be present yet unreachable for this resident.
            if key in ("W02", "W04", "W03") and value is False:
                fact = {
                    "W02": "马桶旁有扶手",
                    "W04": "洗浴区有扶手",
                    "W03": "洗浴区有垫子",
                }[key]
            if key == "W03" and "anti_slip_tile" in space.details:
                tile = (
                    "使用防滑砖" if space.details["anti_slip_tile"] else "未使用防滑砖"
                )
                fact = "、".join(filter(None, [fact, tile]))
            selected = choices.get(ident)
            if (
                key == "T10"
                and "night_waking" in person.conditions
                and "经常夜起" not in hints
            ):
                hints.append("经常夜起")
            if (
                key in ("W02", "W04", "W01", "W05", "R01", "T05", "T01", "R03", "W09")
                and "行" in tags
            ):
                hints.append(
                    {
                        "walker": "助行器通行与停放",
                        "wheelchair": "轮椅停靠与移位",
                        "cane": "用杖时的借力位置",
                    }[
                        next(
                            t
                            for t in person.conditions
                            if t in ("walker", "wheelchair", "cane")
                        )
                    ]
                )
            options = {
                **rule.options,
                "符合日常使用需求": 0,
                "不涉及此活动": "NA",
                "还不清楚": "U",
            }
            if selected is not None and selected not in options:
                raise HTTPException(422, "Invalid activity observation")
            status = options.get(selected, "Q")
            reason = selected or ""
            if selected is None:
                if (
                    value is True
                    and key in ("T01", "T10", "T03", "T04", "W03")
                    and field != "no_shower_anti_slip_mat"
                ):
                    status = 2
                    reason = fact
                elif value is True and key not in ("W02", "W04"):
                    status = "U"
            if (
                selected in ("符合日常使用需求", "还不清楚")
                and value is True
                and (key in ("T03", "T04") or field == "slippery")
            ):
                status = 2
                reason = fact
            if ident in person.incidents.get(space.id, []):
                if status not in (1, 2, 3):
                    raise HTTPException(422, "Incident requires active problem")
                status = 3
                reason += "。" + NEAR
            # Ordinal tie-break only. A profile cannot create a new hazard.
            need = 0
            if status in (1, 2, 3):
                if direct or (selected and key in {"W02", "W04", "W05", "R03", "T06"}):
                    need = 2
                elif hints:
                    need = 1
            rows.append(
                dict(
                    id=ident,
                    rule=key,
                    version=VERSION,
                    **{**rule.model_dump(), "title": title, "options": list(options)},
                    status=status,
                    reason=reason,
                    need=need,
                    hints=hints,
                    direct=direct,
                    fact=fact,
                    observed=observed,
                    visual=visual.get(key),
                    field=field,
                )
            )
    if (set(choices) | set(person.incidents.get(space.id, []))) - {
        r["id"] for r in rows
    }:
        raise HTTPException(422, "Invalid check for room")
    return sorted(
        rows,
        key=lambda r: (
            -int(r["status"]) if isinstance(r["status"], int) else 1,
            -r["need"],
            -len(r["hints"]),
            not bool(r["fact"]),
            r["id"],
        ),
    )
