import json
import os

import httpx
from dotenv import load_dotenv
from pydantic import ValidationError

from .schemas import ROOT, Observations

load_dotenv(ROOT / ".env")


def vision(image, room, feedback, focus=None):
    prompt = (
        f"Room: {room}. Return JSON only. Report visible facts, never severity. "
        "True means hazard present. Use unclear for unseen areas, uncertain absence "
        "or unavailable night conditions. No physical measurements. Include all relevant "
        "hazards once. Schema: "
        + json.dumps(Observations.model_json_schema())
        + feedback
    )
    if focus:
        prompt += (
            f" Return exactly one fact for {focus}. Locate the relevant area first. "
            "Use unclear if that area is cropped or obscured. A mat outside the "
            "shower does not count inside. Door handles are not safety rails."
        )
    return complete(image, prompt)


def complete(image, prompt):
    url, model, key = (os.environ[k] for k in ("VLM_URL", "VLM_MODEL", "VLM_API_KEY"))
    content = [
        {"type": "text", "text": prompt},
        {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + image}},
    ]
    response = httpx.post(
        url,
        headers={"Authorization": "Bearer " + key},
        timeout=30,
        json={"model": model, "messages": [{"role": "user", "content": content}]},
    )
    response.raise_for_status()
    return response.json()["choices"][0]["message"]["content"]


def perceive(call):
    feedback, outputs = "", []
    for attempt in range(2):
        try:
            raw = call(feedback)
            parsed = Observations.model_validate_json(raw)
            if not parsed.facts:
                raise ValueError("empty")
            outputs.append(parsed.model_dump())
            return parsed, attempt, outputs
        except ValidationError as exc:
            feedback = json.dumps(
                exc.errors(
                    include_input=False, include_url=False, include_context=False
                )
            )
            outputs.append({"invalid": [e["type"] for e in exc.errors()]})
        except (KeyError, IndexError, TypeError, ValueError, httpx.HTTPError):
            feedback = "Return a nonempty facts array in valid JSON."
            outputs.append({"error": "unavailable or empty"})
    return None, 1, outputs
