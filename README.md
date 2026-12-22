# Age-Friendly Home · 长者友好家

A mobile web app for families planning home modifications. Review five rooms, compare residents’ needs and decide what fits one household budget.

**[Try the live demo →](https://astiaguo.github.io/age-friendly-home-assessment/#en)**　 · 　[中文体验](https://astiaguo.github.io/age-friendly-home-assessment/#zh)　 · 　[中文说明](#中文说明)

No sign-in, download or API key required. Open **See the assessment** for a room-by-room report, then **Plan your budget**. Change the budget from ¥800 to ¥300 to see which improvements still fit.

## Product preview

<p align="center">
  <img src="docs/screens/start.png" width="23%" alt="English demo home screen" />
  <img src="docs/screens/rooms.png" width="23%" alt="Five rooms selected for review" />
  <img src="docs/screens/photo.png" width="23%" alt="Numbered observations on the bathroom photo" />
  <img src="docs/screens/budget.png" width="23%" alt="Work covered by the household budget and items deferred" />
</p>

[Home](docs/screens/start.png) · [Room selection](docs/screens/rooms.png) · [Photo findings](docs/screens/photo.png) · [Budget allocation](docs/screens/budget.png)

The [web demo](frontend/demo) uses five pre-annotated photos and editable sample answers. The browser recalculates priorities and spending as you make changes. To try your own photos, run the full app locally.

## System architecture

| Stage | Input and decision | Implementation |
| --- | --- | --- |
| Observe | Check photo quality and record visible features. Ask the family to resolve conflicting evidence. | [Image checks](backend/src/image_qc.py) · [Visual observations](backend/src/visual.py) · [Fusion](frontend/src/fusion.ts) |
| Assess | Match confirmed room details to mobility, vision and other needs. | [42 checks](backend/rules/matrix.json) · [Python evaluator](backend/src/matrix.py) · [Demo compiler](frontend/demo/compile.py) |
| Allocate | Combine quotes across rooms and choose work within one spending limit. | [Browser planner](frontend/src/planning.ts) · [FastAPI implementation](backend/src/allocation.py) |

[Architecture notes](docs/architecture.md) · [Demo source](frontend/demo/app.tsx)

## Engineering highlights

- **Reuse room observations.** Change the resident without repeating the photo review. The bedroom and living room share an activity group but keep separate answers.
- **Separate evidence from spending.** A photo can show a rail. Its load capacity needs confirmation. Unconfirmed findings stay out of paid work.
- **Protect funding.** Select a task in the household plan to fund it after urgent work and before automatic suggestions. Tap again to release it.
- **Handle a shortfall.** If an urgent repair costs ¥800 and the budget is ¥600, reserve ¥600 and show the ¥200 gap. Free actions remain available.
- **Explain changes.** Recalculate the plan at −30% and +30% prices with the budget held fixed. A [decision record](frontend/src/decision.ts) captures the inputs and results for [replay](frontend/tests/replay.js).

## Evaluation and testing

In a [development review](docs/evaluation.md) of 12 images, 20 of 40 image–question pairs had a usable reference label. Asking separate questions detected 6 of 13 positive cases. The model abstained on two positives. The small, retrospectively labeled sample limits what we can infer about performance in other homes.

Automated checks cover [rule branches](backend/tests/test_matrix.py), [allocation against exhaustive search](backend/tests/test_allocation.py), [language parity](frontend/tests/english.spec.ts) and [offline interaction](frontend/demo/test.mjs). Run these commands after setup in a separate terminal at the repository root.

```sh
(cd backend && ../.venv/bin/python -m pytest -q)
(cd frontend && npx playwright install chromium --only-shell && npm test)
(cd frontend && node demo/build.mjs && node demo/test.mjs && node demo/gallery.mjs)
```

## Run locally

Use Python 3.12 and Node.js 24. From the repository root, run

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
(cd backend && ../.venv/bin/python -m uvicorn src.mobile:app --host 127.0.0.1 --port 8000)
```

Open http://127.0.0.1:8000. Manual entry works without a vision model. On macOS, use `Start-Local.command` after setup or `Start-Phone.command` for a one-hour QR session. Phone access uses unencrypted HTTP. Use trusted Wi-Fi and non-sensitive images. Press Control+C to stop.

## Project background

The original team prototype received third prize in the interactive space track of the Yangtze River Delta regional competition at the 2026 Douyin AI hackathon. This repository contains the subsequent standalone implementation and evaluation tools. The team's original source code is excluded.

---

## 中文说明

长者友好家是一款面向家庭的手机网页应用。你可以查看五个房间，切换长者的身体情况，再按全屋预算决定哪些改造先做。

**[打开中文演示 →](https://astiaguo.github.io/age-friendly-home-assessment/#zh)**　 · 　[英文演示](https://astiaguo.github.io/age-friendly-home-assessment/#en)

无需登录、下载或提供 API 密钥。点击「直接看评估报告」，按房间查看建议，再进入「规划全屋预算」。试着把预算从 800 元改到 300 元，看看哪些项目还能安排。

### 产品预览

[首页](docs/screens/start.png) · [房间选择](docs/screens/rooms.png) · [照片标注](docs/screens/photo.png) · [预算分配](docs/screens/budget.png)

[在线演示](frontend/demo)使用五张提前标注的照片，示例回答可以修改。每次调整后，浏览器都会重新计算优先级和预算。想用自己的照片，可以运行本地完整版。

### 系统架构

| 环节 | 处理方式 | 实现 |
| --- | --- | --- |
| 收集信息 | 检查画质，记录照片中可见的特征。照片和文字有冲突时，请家属确认。 | [画质检查](backend/src/image_qc.py) · [视觉观察](backend/src/visual.py) · [信息融合](frontend/src/fusion.ts) |
| 评估 | 将已确认的房间情况与长者的行动、视力等需求结合。 | [42 项检查](backend/rules/matrix.json) · [Python 规则引擎](backend/src/matrix.py) · [演示版规则编译](frontend/demo/compile.py) |
| 分配预算 | 汇总各房间报价，在同一笔预算内安排项目。 | [浏览器计算](frontend/src/planning.ts) · [FastAPI 实现](backend/src/allocation.py) |

[架构说明](docs/architecture.md) · [演示源码](frontend/demo/app.tsx)

### 工程设计

- **房间信息可以复用。** 切换长者无需重新核对照片。卧室和客厅共用一组规则，各自保留回答。
- **区分观察和支出。** 照片能看到扶手，承重能力仍需确认。未确认的问题不会直接计入付费改造。
- **优先保障。** 在全屋清单中点选项目，先安排紧急项目，再安排你选的项目。再点一次即可取消。
- **预留紧急费用。** 紧急维修需要 800 元，预算只有 600 元时，系统会预留 600 元并显示还差 200 元，免费项目仍可安排。
- **解释方案变化。** 保持预算不变，将报价分别下调和上调 30%，重新计算项目清单。[决策记录](frontend/src/decision.ts)保存输入和结果，支持[回放](frontend/tests/replay.js)。

### 评测与测试

[开发阶段的视觉评测](docs/evaluation.md)使用了 12 张图片。40 个图像与问题组合中，20 个有明确参考标签。分开提问时，模型检出 13 个正例中的 6 个，另有 2 个正例未作判断。样本较小，部分标签在查看模型输出后补充，结果不能直接推广到其他家庭。

自动化测试覆盖[规则分支](backend/tests/test_matrix.py)、[预算分配与穷举结果对照](backend/tests/test_allocation.py)、[中英文结果一致性](frontend/tests/english.spec.ts)和[离线交互](frontend/demo/test.mjs)。安装完成后，另开终端，在仓库根目录执行以下命令。

```sh
(cd backend && ../.venv/bin/python -m pytest -q)
(cd frontend && npx playwright install chromium --only-shell && npm test)
(cd frontend && node demo/build.mjs && node demo/test.mjs && node demo/gallery.mjs)
```

### 本地运行

使用 Python 3.12 和 Node.js 24，在仓库根目录运行以下命令。

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
(cd backend && ../.venv/bin/python -m uvicorn src.mobile:app --host 127.0.0.1 --port 8000)
```

打开 http://127.0.0.1:8000。无需视觉模型即可手动填写。macOS 安装后可双击 `Start-Local.command`，也可通过 `Start-Phone.command` 开启一小时扫码体验。手机连接使用未加密的 HTTP，请在可信 Wi-Fi 下使用非敏感图片。按 Control+C 停止服务。

### 项目背景

团队原型获 2026 年抖音 AI 黑客松长三角区域赛互动空间赛道三等奖。本仓库收录后续独立实现及评测工具，未包含团队原始源码。
