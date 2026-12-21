from uuid import UUID

from fastapi import FastAPI, HTTPException

from . import trace_logger
from .schemas import Request
from .service import assess as run_assessment

app = FastAPI()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/traces/{trace_id}")
def replay(trace_id: UUID):
    entry = trace_logger.lookup(str(trace_id))
    if entry is None:
        raise HTTPException(404, "Unknown trace")
    return entry


@app.post("/assess")
def assess(request: Request):
    return run_assessment(request)
