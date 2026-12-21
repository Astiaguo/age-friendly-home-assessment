"""Extract review candidates only. Do not send family text to a vision provider."""

import re
from typing import Literal

from pydantic import Field

from .guided import Room, hazards
from .schemas import Hazard, Model

Detail = Literal["anti_slip_tile", "standing_water", "slippery", "missing_night_light"]
Feature = Hazard | Detail


class Note(Model):
    room: Room
    text: str = Field(min_length=1, max_length=500)


class Candidate(Model):
    feature: Feature
    value: bool
    phrase: str


# Closed phrases: unsupported modifiers, reported uncertainty and questions
# must not become negative evidence. no_* fields use hazard polarity.
PATTERNS = {
    "missing_night_light": (
        r"(?:床头|床边|走廊|晚上|夜里|这里)?",
        r"(?:感应)?小?夜灯",
        True,
    ),
    "door_threshold": (
        r"(?:入口处?|门口|出入口|淋浴区入口|门外|门内|这里)?",
        r"(?:门槛|台阶|高差|凸起)",
        False,
    ),
    "floor_clutter": (
        r"(?:地上|地面上?|通道里?|过道上?|路上|床边|床尾)?",
        r"(?:杂物|障碍物|挡路的东西)",
        False,
    ),
    "no_toilet_grab_bar": (
        r"(?:马桶|坐便器|便器)(?:旁边?|两侧|边|附近|的旁边)?",
        r"(?:安全)?(?:扶手|抓杆)",
        True,
    ),
    "no_shower_grab_bar": (
        r"(?:淋浴区?|洗澡区|浴缸)(?:内|里|旁边?|墙上)?",
        r"(?:安全)?(?:扶手|抓杆)",
        True,
    ),
    "no_shower_anti_slip_mat": (
        r"(?:淋浴区?|洗澡区|地面|地上)?(?:里|内|地面)?",
        r"防滑垫",
        True,
    ),
    "anti_slip_tile": (
        r"(?:淋浴区)?(?:地面|地砖|地板)?(?:本身)?",
        r"防滑(?:地|瓷)?砖",
        False,
    ),
    "standing_water": (
        r"(?:洗完澡后?|洗澡后|淋浴区)?(?:地面|地上)?(?:偶尔|经常|有时)?",
        r"积水",
        False,
    ),
}
VERB = r"(没有|没|未|无|不是|并非|有|是|为|安装了?|装了?|铺了?|用的是|使用了?|采用了?|铺的是|用了|放了|存在|会)"
UNCERTAIN = re.compile(
    r"不清楚|可能|不确定|好像|不知道|不太|没看|没拍|看不|是否|是不是|似乎|应该|计划|准备|建议|如果|打算|没注意|也许|想装|不记得"
)


def detect(s):
    # Recognise explicit rails regardless of mounting. A handle alone is not a rail.
    rail = re.fullmatch(
        r"(马桶|坐便器|便器|淋浴区|洗澡区|洗浴区|浴缸)(?:旁边?|两侧|侧面|边|附近|里|内)?"
        r"(?:的)?(?:[一-龥]{1,8}(?:上|旁|侧面|边))?(?:已|已经)?(没有|没装|未装|无|有|安装了|装了|集成了|配有)"
        r"(?:一个|一根|两个)?(?:专用|承重|安全|落地式|折叠式|可折叠|固定式|一体式|的)*(?:扶手|抓杆)",
        s,
    )
    if rail and not re.search(
        "不|并非|非承重|没法|未能|无法|没有.*有|没拍|没看|未见|看见|准备|想要", s
    ):
        feature = (
            "no_toilet_grab_bar"
            if rail[1] in ("马桶", "坐便器", "便器")
            else "no_shower_grab_bar"
        )
        return feature, rail[2] in ("没有", "没装", "未装", "无")
    for key, (where, obj, reverse) in PATTERNS.items():
        m = re.fullmatch(
            where
            + r"(?:已经|已|还|也|都|有点)?"
            + VERB
            + r"(?:有|安装|装|铺|放|使用)?(?:了|的)?(?:一个|一些|明显的|明显|些|点|任何|专用的?)?"
            + obj,
            s,
        )
        if m:
            negative = m[1] in ("没有", "没", "未", "无", "不是", "并非")
            return key, negative == reverse
    if re.fullmatch(
        r"(?:夜间|夜里|晚上|夜晚)(?:起床|起夜|走廊|通道|过道)?(?:没有灯|没灯|太暗|很暗|看不清路|照明不足|要摸黑)",
        s,
    ):
        return "poor_night_lighting", True
    if re.fullmatch(r"(?:夜间|夜里|晚上|夜晚)(?:照明充足|能看清路|光线充足)", s):
        return "poor_night_lighting", False
    m = re.fullmatch(
        r"(?:洗完澡后?|洗澡后|淋浴区)?(?:地面|地砖|地上)?(?:湿了以后|湿了|遇水)?(?:还是|仍然|仍|也)?(不滑|不容易打滑|不会打滑|很滑|容易打滑|会打滑|经常打滑|偶尔打滑|打滑)",
        s,
    )
    if m:
        return "slippery", not m[1].startswith("不")


# Only complete phrases qualify. Keep uncertainty and unrecognized modifiers out.
ENGLISH_FEATURES = {
    "no_toilet_grab_bar": r"(?:toilet grab bar|grab bar (?:by|next to|beside) (?:the )?toilet)",
    "no_shower_grab_bar": r"(?:shower grab bar|grab bar in (?:the )?shower)",
    "no_shower_anti_slip_mat": r"(?:non[- ]slip )?shower mat",
    "door_threshold": r"(?:raised )?threshold|step at the entrance",
    "floor_clutter": r"clutter(?: (?:on the floor|in the way))?|blocked path",
    "anti_slip_tile": r"(?:anti|non)[- ]slip tiles",
    "standing_water": r"standing water",
    "missing_night_light": r"night ?light",
    "poor_night_lighting": r"poor night lighting|dark at night",
    "slippery": r"slippery(?: floor| when wet)?",
}


def english_note(part):
    text = " ".join(part.casefold().split())
    if text in ("not slippery", "the floor is not slippery"):
        return "slippery", False
    if text in ("the floor is slippery", "the floor is slippery when wet"):
        return "slippery", True
    for field, pattern in ENGLISH_FEATURES.items():
        match = re.fullmatch(
            rf"(?:there (?:is|are) )?(no |a |an )?(?:{pattern})", text
        )
        if match:
            missing = match[1] == "no "
            return field, missing if field.startswith(("no_", "missing_")) else not missing


def extract_note(note: Note):
    allowed = set(hazards(note.room)) | {
        "standing_water",
        "slippery",
        "missing_night_light",
    }
    if note.room == "bathroom":
        allowed.add("anti_slip_tile")
    found = []
    skipped = 0
    for sentence in re.split(r"[.。；;！!\n]", note.text):
        if not sentence.strip():
            continue
        if "?" in sentence or "？" in sentence:
            skipped += 1
            continue
        for part in re.split(r"[,，、]|但是|不过|而且|并且|但|同时", sentence):
            s = re.sub(r"\s+", "", part)
            if not s:
                continue
            # Keep the location scoped to the selected room.
            prefix = re.match(r"^(卫生间|浴室|卧室|厨房|走廊|玄关)(?:里|内|的)?", s)
            if prefix:
                target = {
                    "卫生间": "bathroom",
                    "浴室": "bathroom",
                    "卧室": "bedroom",
                    "厨房": "kitchen",
                    "走廊": "hallway",
                    "玄关": "hallway",
                }[prefix[1]]
                if target != note.room:
                    skipped += 1
                    continue
                s = s[prefix.end() :]
            result = (
                (english_note(part) or detect(s)) if not UNCERTAIN.search(s.replace("看不清路", "")) else None
            )
            if not result or result[0] not in allowed:
                skipped += 1
                continue
            key, value = result
            found.append(Candidate(feature=key, value=value, phrase=part.strip()))
    return {"candidates": found, "skipped": skipped}
