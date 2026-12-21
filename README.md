# Age-Friendly Home · 长者友好家

A mobile web app for families planning home modifications. Review a room once, compare the needs of different residents, and decide what fits one household budget.

[Run locally](#run-locally) · [Architecture](docs/architecture.md) · [Tests](#verify-the-results) · [Vision evaluation](docs/evaluation.md) · [中文使用指南](docs/local-release.md)

<p align="center">
  <img src="docs/screens/start.png" width="23%" alt="Home screen with a sample assessment option" />
  <img src="docs/screens/guide.png" width="23%" alt="Bathroom photo framing guide" />
  <img src="docs/screens/report.png" width="23%" alt="Two priorities for a resident who uses a cane" />
  <img src="docs/screens/budget.png" width="23%" alt="Household plan with 180 yuan allocated out of 300" />
</p>

*The Chinese-language interface, captured in Chromium at 390 × 844 using the built-in bathroom example. [Reproduce these screens](frontend/tests/showcase.spec.js).*

## One bathroom, two decisions

The path is obstructed and the room is poorly lit at night. Clearing the path costs ¥180 in this example. A night light costs ¥200. The family has ¥300.

| Change only the resident profile | First action | Spent | Left |
| --- | --- | ---: | ---: |
| [Uses a cane](docs/screens/budget.png) | Clear the path | ¥180 | ¥120 |
| [Walks independently with reduced vision](docs/screens/vision.png) | Add a night light | ¥200 | ¥100 |

Both tasks have the same grade. The [assessment matrix](backend/rules/matrix.json) matches the walking aid to the obstructed path and reduced vision to lighting. That match comes before price. The family can override the order within a grade. At ¥380 both actions fit.

**An observation belongs to a room. A recommendation belongs to a person.** A family can change the profile without uploading a photo again. A missing grab bar remains visible in the room record even when the current resident needs no support standing up.

## Run locally

Use Python 3.12 and Node.js 24 on macOS or Linux. The example uses bundled observations and runs without model credentials. Install dependencies from the repository root.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
(cd backend && ../.venv/bin/python -m uvicorn src.mobile:app --host 127.0.0.1 --port 8000)
```

Open [the app](http://127.0.0.1:8000/). To reproduce the comparison above, follow these steps.

1. Select **开始居家评估 → 使用拐杖 → 选择房间 → 浴室 → 查看拍摄指引**.
2. Choose **不用照片，体验浴室示例 → 分析并生成报告 → 下一步**.
3. Under **填写或修改报价**, enter 180 for **清通道**. Set **全屋预算** to 300.
4. Select **返回报告 → 编辑档案**. Choose **行动自如** and **视力下降**. Save, then tap **下一步**. The quote and limit stay fixed.

The shortcut **先看浴室示例** opens the original single-room comparison. Choose **按家人情况评估** to switch to the household workflow.

## How the decision is made

| Question | Code to inspect | Check |
| --- | --- | --- |
| What can a photo establish? | [Quality checks](backend/src/image_qc.py) and [visual observations](backend/src/visual.py) propose observations. [Fusion](frontend/src/fusion.ts) asks the family to resolve conflicts. | [Evidence tests](backend/tests/test_fusion.py) |
| Which findings apply to this person? | [Python rules](backend/src/matrix.py) combine reviewed facts with functional needs. Unknowns stay out of paid work. | [All 42 rule branches](backend/tests/test_matrix.py) |
| What fits across rooms? | [Household planning](frontend/src/planning.ts) evaluates quotes and same-grade swaps. [FastAPI](backend/src/allocation.py) independently computes the allocation. | [Exhaustive comparison on small cases](backend/tests/test_allocation.py) |
| Why was an item deferred? | A [decision snapshot](frontend/src/decision.ts) records rules, quotes, preferences, funding and price scenarios. [Replay](frontend/tests/replay.js) reruns the assessment and compares results. | [Detect a one-cent difference](frontend/tests/replay.spec.js) |

**When money is tight.** With a confirmed ¥800 urgent repair and a ¥600 budget, the planner reserves ¥600 and shows a ¥200 shortfall. Free actions remain available. It recalculates the plan as quotes change and identifies which actions stay funded across a common ±30% price range.

**Scope.** The 42 checks cover four room types and include questions about daily activities. The vision model handles a smaller set of visible features. The prototype cannot infer floor friction, precise clearance or personal ability from a photo. Quotes in examples are illustrative. The model assumes independently priced tasks, with an explicit option to share a call device within one bathroom.

## Verify the results

From the root, after building the app, run the following in a second terminal. Playwright starts its own loopback server.

```sh
(cd backend && ../.venv/bin/python -m pytest -q)
(cd frontend && npx playwright install chromium --only-shell && npm test)
```

- [Browser tests](frontend/tests/flow.spec.ts) exercise the six screens, conflicting evidence, switching residents and stale responses. The [gallery test](frontend/tests/showcase.spec.js) reproduces the table above.
- [Planning tests](frontend/tests/planning.spec.ts) cover exact budgets, room order, emergency reserves, shared devices and price thresholds. An [opt-in walkthrough](frontend/tests/private.spec.js) uses two local photos across four profiles and five budgets.
- The [evaluation harness](backend/eval/local.py) separates development and test households, records abstentions and runs three shuffled passes. [Synthetic cases](backend/tests/test_private_eval.py) verify metric arithmetic. The [paired visual regression protocol](backend/eval/SYNTHETIC.md) tests the local model on 12 pairs of generated diagrams and tracks answers lost to the original room filter. **Real-world vision performance has not been established.** In a [12-image development review](docs/evaluation.md), the current mobile route made two scorable automatic calls on nine assessable pairs within its automatic scope. Both concerned path clutter. The family still reviews the room before planning.

## Photos and local use

The mobile photo route uses the selected room and a [shared object vocabulary](backend/src/visual.py) across local and hosted inference. Photo hints link to 27 of the 42 checks. The rest use activity answers or family information. A potential grip can be mounted anywhere. A photo cannot establish whether it bears weight or works for a particular transfer. Family notes are reviewed before use. The report keeps observations separate from resident-specific activity answers, and only graded problems enter the budget. Earlier experiments use the historical detector in local_vision.analyze.

Manual entry and samples work without a model. Both launchers read the backend configuration. To try a compatible hosted vision service, copy [the example](backend/.env.example) to the ignored `backend/.env`, replace the example endpoint and model, set the private key there, and explicitly enable `ENABLE_MOBILE_VISION=1` with `LOCAL_VISION=0`. Photos go to the configured provider only after consent in the mobile flow. Never put keys in the frontend or commit the private file.

[Single-question evaluation](backend/eval/split.py) compares the same photo across focused requests. It stays outside the default user flow because a higher answer rate can include unsupported claims.  For optional local inference, install Ollama, pull `qwen3-vl:2b` and start the server with `LOCAL_VISION=1`. The browser sends a resized image to the host for quality checks. Model analysis requires another user action. The household flow keeps observations in memory. [Decision exports](docs/紧急资金与决策回放.md) contain sensitive structured data and should stay private.

On macOS, **启动本地体验.command** runs on the Mac. **手机扫码体验.command** offers a one-hour QR session over unencrypted HTTP on a trusted private network. Use non-sensitive test images. Keep the terminal open and stop it with Control+C.

## Project origin

The original team prototype received third prize in the interactive space track of the Yangtze River Delta regional competition at the 2026 Douyin AI hackathon. This repository contains the subsequent standalone implementation and evaluation tools. The team's original source code is excluded.
