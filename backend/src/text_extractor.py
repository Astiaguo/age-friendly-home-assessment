import re

from .schemas import Fact


def extract(text):
    clauses = re.split(r"[，。；,;\n]", text)
    tile = any(
        re.fullmatch(
            r"(?:淋浴区|浴室|地面)?(?:确认|已)?(?:是|为|铺了|使用)?防滑砖", c.strip()
        )
        for c in clauses
    )
    facts = []
    for c in clauses:
        if re.fullmatch(r"(?:门口)?(?:有|存在)?(?:门槛|台阶)", c.strip()):
            facts.append(
                Fact(
                    fact_id="family-step",
                    hazard="door_threshold",
                    observed=True,
                    confidence=1.0,
                )
            )
            break
    return tile, facts
