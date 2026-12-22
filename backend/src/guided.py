"""Local photo checks and optional, explicitly requested model perception."""

import os
from typing import Literal, get_args
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException
from pydantic import Field

from . import local_vision, visual
from .image_qc import inspect_image
from .schemas import Hazard, Model

router = APIRouter(prefix="/api/v1")
Room = Literal["bathroom", "bedroom", "hallway", "kitchen"]
Answer = bool | Literal["unclear"]


def hazards(room: Room):
    return [
        h for h in get_args(Hazard) if room == "bathroom" or not h.startswith("no_")
    ]


def provider():
    if os.getenv("LOCAL_VISION") == "1":
        return local_vision.PROVIDER
    url = urlparse(os.getenv("VLM_URL", ""))
    if (
        url.scheme == "https"
        and os.getenv("VLM_MODEL")
        and os.getenv("VLM_API_KEY")
        and os.getenv("ENABLE_MOBILE_VISION") == "1"
    ):
        return url.hostname
    return None


class Photo(Model):
    room: Room
    image: str = Field(min_length=1, max_length=8000000)
    consent_host: str | None = None
    focus: Hazard | None = None


@router.post("/photo")
def inspect(photo: Photo):
    if photo.focus is not None and (
        photo.focus not in hazards(photo.room) or photo.focus == "poor_night_lighting"
    ):
        raise HTTPException(422, "Unsupported visual target")
    image, error, checks = inspect_image(photo.image)
    if error:
        return {"status": "retake", "message": error, "checks": checks}
    host = provider()
    if photo.consent_host is None:
        return {
            "status": "ready",
            "provider": host,
            "checks": checks,
            "labels": {k: v for k, (_, v) in visual.catalog(photo.room).items()},
        }
    if not host or host != photo.consent_host:
        raise HTTPException(403, "Vision provider unavailable")
    keys = [photo.focus] if photo.focus else hazards(photo.room)
    return visual.observe(
        image, photo.room, keys, host == local_vision.PROVIDER, photo.focus
    )
