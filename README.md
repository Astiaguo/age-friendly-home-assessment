# Age-Friendly Home · 长者友好家

**[Try the live demo →](https://astiaguo.github.io/age-friendly-home-assessment/#en)**　·　[中文体验](https://astiaguo.github.io/age-friendly-home-assessment/#zh)　·　[中文说明](#中文说明)

Which home improvements should come first when a family can only afford a few? Explore five rooms, change the resident’s mobility needs and see how the same budget buys a different plan.

**No account, download or API key required.** The photo notes are prepared in advance. Your answers, priorities and quotes drive the assessment and budget calculation in your browser. Try changing the budget from ¥800 to ¥300 and compare what gets deferred.

[Architecture](docs/architecture.md) · [Vision evaluation](docs/evaluation.md) · [Demo source](frontend/demo) · [Run locally](#run-locally)

<p align="center">
  <img src="docs/screens/start.png" width="23%" alt="Home screen with a sample assessment option" />
  <img src="docs/screens/guide.png" width="23%" alt="Bathroom photo framing guide" />
  <img src="docs/screens/report.png" width="23%" alt="Two priorities for a resident who uses a cane" />
  <img src="docs/screens/budget.png" width="23%" alt="Household plan with 180 yuan allocated out of 300" />
</p>

*English screenshots from the [local bathroom walkthrough](frontend/tests/showcase.spec.js). The web demo starts with five sample photos and skips camera setup.*

## One bathroom, two decisions

The path is obstructed and the room is poorly lit at night. Clearing the path costs ¥180 in this example. A night light costs ¥200. The family has ¥300.

| Change only the resident profile | First action | Spent | Left |
| --- | --- | ---: | ---: |
| [Uses a cane](docs/screens/budget.png) | Clear the path | ¥180 | ¥120 |
| [Walks independently with reduced vision](docs/screens/vision.png) | Add a night light | ¥200 | ¥100 |

Both tasks have the same grade. The [assessment matrix](backend/rules/matrix.json) matches the walking aid to the obstructed path and reduced vision to lighting. That match comes before price. The family can override the order within a grade. At ¥380 both actions fit.

## How it works

| Question | Code to inspect | Check |
| --- | --- | --- |
| What can a photo establish? | [Quality checks](backend/src/image_qc.py) and [visual observations](backend/src/visual.py) propose observations. [Fusion](frontend/src/fusion.ts) asks the family to resolve conflicts. | [Evidence tests](backend/tests/test_fusion.py) |
| Which findings apply to this person? | [Python rules](backend/src/matrix.py) combine reviewed facts with functional needs. Unknowns stay out of paid work. | [All 42 rule branches](backend/tests/test_matrix.py) |
| What fits across rooms? | [Household planning](frontend/src/planning.ts) evaluates quotes and same-grade swaps. [FastAPI](backend/src/allocation.py) independently computes the allocation. | [Exhaustive comparison on small cases](backend/tests/test_allocation.py) |
| Why was an item deferred? | A [decision snapshot](frontend/src/decision.ts) records rules, quotes, preferences, funding and price scenarios. [Replay](frontend/tests/replay.js) reruns the assessment and compares results. | [Detect a one-cent difference](frontend/tests/replay.spec.js) |

**When money is tight.** With a confirmed ¥800 urgent repair and a ¥600 budget, the planner reserves ¥600 and shows a ¥200 shortfall. Free actions remain available. It recalculates the plan as quotes change and identifies which actions stay funded across a common ±30% price range.

The [42 checks](backend/rules/matrix.json) cover four activity groups. The bedroom and living room share a group. A photo alone cannot establish floor friction, exact clearances or the resident’s abilities. All sample prices are illustrative.

## Run locally

Use Python 3.12 and Node.js 24 from the repository root. Open http://127.0.0.1:8000 and switch languages in the top right. You can enter observations manually without a vision model.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
(cd backend && ../.venv/bin/python -m uvicorn src.mobile:app --host 127.0.0.1 --port 8000)
```

On macOS, use `Start-Local.command` after setup. `Start-Phone.command` opens a one-hour QR session over unencrypted HTTP. Use trusted Wi-Fi and non-sensitive photos. Press Control+C to stop.

## Tests

Run from the repository root after setup. The last command builds the standalone demo and tests it offline.

```sh
(cd backend && ../.venv/bin/python -m pytest -q)
(cd frontend && npx playwright install chromium --only-shell && npm test)
(cd frontend && node demo/build.mjs && node demo/test.mjs)
```

## Project origin

The original team prototype received third prize in the interactive space track of the Yangtze River Delta regional competition at the 2026 Douyin AI hackathon. This repository contains the subsequent standalone implementation and evaluation tools. The team's original source code is excluded.

---

## 中文说明

**[打开中文版 →](https://astiaguo.github.io/age-friendly-home-assessment/#zh)**　·　[工程架构](docs/architecture.md)　·　[视觉评测](docs/evaluation.md)　·　[演示源码](frontend/demo)

预算有限，家里先改哪里？你可以查看五个房间，切换长者的行动情况，再把预算从 800 元调到 300 元，看看哪些项目需要暂缓。

无需登录、下载或提供 API 密钥。照片里的观察记录已提前整理好，浏览器会根据你的回答、优先顺序和报价实时计算评估结果与全屋预算。上方四张英文截图来自[本地浴室示例](frontend/tests/showcase.spec.js)，在线版直接使用五张示例图，跳过相机设置。

### 同一间浴室，两种选择

通道有杂物，夜间照明不足。清理通道报价 180 元，安装夜灯 200 元。预算只有 300 元时，两项风险同级，长者的具体需要会影响先后顺序。

| 长者情况 | 优先安排 | 花费 | 剩余 |
| --- | --- | ---: | ---: |
| [使用拐杖](docs/screens/budget.png) | 清理通道 | 180 元 | 120 元 |
| [独立行走、视力下降](docs/screens/vision.png) | 安装夜灯 | 200 元 | 100 元 |

家属可以调整同级项目的顺序。预算达到 380 元，两项都能做。

### 如何得出方案

| 问题 | 实现 | 测试 |
| --- | --- | --- |
| 照片能说明什么？ | 本地版先做[画质检查](backend/src/image_qc.py)，再将[视觉观察](backend/src/visual.py)与[家属补充](frontend/src/fusion.ts)合并，冲突时由家属确认。 | [证据合并](backend/tests/test_fusion.py) |
| 哪些问题与长者有关？ | [规则引擎](backend/src/matrix.py)结合已确认事实和身体情况，未确认的项目不直接计费。 | [42 项规则](backend/tests/test_matrix.py) |
| 全屋预算怎么分？ | [前端](frontend/src/planning.ts)处理报价和同级替换，本地版另有[后端独立计算](backend/src/allocation.py)。 | [小规模穷举对照](backend/tests/test_allocation.py) |
| 为什么暂缓某项？ | [决策记录](frontend/src/decision.ts)保存规则、报价、偏好和试算结果，支持[回放](frontend/tests/replay.js)。 | [一分钱差异检测](frontend/tests/replay.spec.js) |

紧急维修需 800 元、预算只有 600 元时，系统会预留 600 元，显示还差 200 元，免费项目仍可做。报价变化后会重新分配预算，并检查价格整体上下浮动 30% 时哪些项目仍能安排。

[42 项检查](backend/rules/matrix.json)分为四组，卧室和客厅共用一组。单张照片无法确定地面摩擦力、精确净宽或长者的活动能力。示例报价仅供试算。

### 本地运行

使用 Python 3.12 和 Node.js 24，在仓库根目录运行以下命令。打开 http://127.0.0.1:8000，右上角可切换语言。没有视觉模型也能手动填写。

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
(cd backend && ../.venv/bin/python -m uvicorn src.mobile:app --host 127.0.0.1 --port 8000)
```

macOS 完成安装后可双击 `Start-Local.command`。`Start-Phone.command` 提供一小时扫码体验，使用未加密的 HTTP，请在可信 Wi-Fi 下使用非敏感图片。按 Control+C 停止。

### 测试

完成安装后在仓库根目录执行。最后一行会构建网页版并进行离线测试。

```sh
(cd backend && ../.venv/bin/python -m pytest -q)
(cd frontend && npx playwright install chromium --only-shell && npm test)
(cd frontend && node demo/build.mjs && node demo/test.mjs)
```

### 项目来源

团队原型获 2026 年抖音 AI 黑客松长三角区域赛互动空间赛道三等奖。本仓库收录后续独立实现及评测工具，未包含团队原始源码。
