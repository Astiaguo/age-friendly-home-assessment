# Paired visual regression experiment

This is a controlled test of a local model and its room check. The fixtures are original diagrams, not photographs. There are 12 pairs, each varying one visual property, with 24 unique images. They exercise five target fields using single-target mode. The renderer fixes the label, expected legacy severity, and expected matrix state before inference. Related templates, mirrored layouts and repeated backgrounds limit generalization. Do not report these results as household accuracy or clinical validation.

Run from the project root with the project's Python environment, Chromium for Playwright and a local Ollama installation with qwen3-vl:2b available. Use a fresh output directory.

```sh
node backend/eval/render-synthetic.cjs logs/synthetic-run
cd backend
../.venv/bin/python -m eval.synthetic ../logs/synthetic-run
../.venv/bin/python -m eval.score_synthetic ../logs/synthetic-run
```

- cases.json fixes the expected values. The adapter uses the selected room to scope the checks. The model receives the normalized image and the target question. It receives neither the answer nor the expected grade.
- predictions.jsonl retains three seeded passes in execution order, including quality checks, digests and the adapter's output. Inference uses a fixed temperature of zero. The collector refuses to overwrite a previous log.
- results.json can be recomputed from the saved files without a model. Checks reject missing passes, unexpected request order or different fixture hashes. Scores use the first pass only. Later passes measure reproducibility, not a larger sample.
- Positive means the feature is present, including missing equipment for the three absence checks. Abstentions are counted separately. The original adapter discarded all answers on a scene mismatch. The revised adapter keeps shared checks even when the scene is unknown or conflicts with the selection. Operational recall includes positive abstentions in the denominator. A pair succeeds only if both positive and negative images are correctly classified.
- The legacy result maps a positive answer through the project's first-match severity rule for that profile. A false result means no finding and an abstention is ungraded. No numeric confidence is inferred. Agreement on hazard-positive cases includes all missed hazards in its denominator.
- The household matrix can request more information (Q) or retain uncertainty (U). Its state agreement includes these labels. It does not measure high/medium/low accuracy. Activity-grade contracts are checked separately in tests/test_synthetic_protocol.py.

Synthetic regression and the private evaluation entry point (python -m eval.local) are intentionally separate. Never add private photographs to the renderer.

## Room selection regression

With the same 24 diagrams, three passes and qwen3-vl:2b, the old adapter discarded images 02, 06, 08 and 09 on every pass. The new adapter still received an unknown scene for these four on the first pass. Using their feature answers raised first-pass coverage from 20/24 to 24/24 and operational recall from 9/12 to 12/12. All 24 revised responses repeated across three passes. This measures the adapter change on known fixtures. The single-target protocol does not exercise the separate bathroom overview visibility checks.

These diagrams are excluded from the [photo development table](../../docs/evaluation.md). The original detector remains available for historical comparisons. The current mobile adapter is tested separately.
