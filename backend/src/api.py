from uuid import UUID, uuid4

from fastapi import FastAPI, HTTPException

from . import perception, trace_logger
from .budget_optimizer import optimize
from .image_qc import prepare
from .rule_engine import RULES, apply
from .schemas import Observations, Request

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
    observations = request.mock or Observations(facts=[])
    outputs, retries = [], 0
    status, checklist = "ok", []
    if request.mock:
        outputs = [request.mock.model_dump()]
    if request.image_base64 is not None:
        image, error = prepare(request.image_base64)
        if error:
            status, checklist = "retake", [error]
        else:
            observations, retries, outputs = perception.perceive(
                lambda feedback: perception.vision(image, request.room, feedback)
            )
            if observations is None:
                status = "fallback"
                checklist = ["检查通道杂物及高差", "核实夜间照明", "核实浴室防滑和抓杆"]
    facts, findings, questions = [], [], []
    plan = None
    if status == "ok":
        facts, findings, questions = apply(request, observations)
        if request.image_base64:
            seen = {f.hazard for f in facts}
            missing = {
                r.hazard_zh
                for r in RULES
                if r.hazard not in seen
                and (request.room == "bathroom" or not r.hazard.startswith("no_"))
            }
            questions.extend(f"未返回观察，请核实「{h}」。" for h in sorted(missing))
        if not facts:
            questions.append("请补充具体观察或照片。")
        plan = optimize(findings, request).model_dump(mode="json")
    report = {
        "trace_id": str(uuid4()),
        "status": status,
        "checklist": checklist,
        "facts": [f.model_dump() for f in facts],
        "findings": [f.model_dump() for f in findings],
        "clarification_questions": questions,
        "plan": plan,
    }
    trace_logger.save(request, report, outputs, retries)
    return report
