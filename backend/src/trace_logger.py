import json
from datetime import UTC, datetime
from threading import Lock

from .schemas import ROOT

LOG = ROOT / "logs/traces.jsonl"
lock = Lock()


def save(request, report, outputs, retries):
    # Never persist images, free-form family notes or unvalidated model text.
    payload = request.model_dump(exclude={"image_base64", "text"})
    entry = {
        "timestamp": datetime.now(UTC).isoformat(),
        "trace_id": report["trace_id"],
        "request_payload": payload,
        "raw_model_output": outputs,
        "retry_count": retries,
        "matched_rules": [f["id"] for f in report["findings"]],
        "budget_plan": report["plan"],
        "final_report": report,
    }
    LOG.parent.mkdir(exist_ok=True, parents=True)
    with lock, LOG.open("a", encoding="utf8") as stream:
        stream.write(json.dumps(entry, ensure_ascii=False) + "\n")


def lookup(trace_id):
    if LOG.exists():
        with lock, LOG.open(encoding="utf8") as stream:
            for line in stream:
                entry = json.loads(line)
                if entry["trace_id"] == trace_id:
                    return entry
