# What the vision tests measure

The main product is a household planner. A photograph can prompt a question about a grip or a mat. A family member confirms its function before it can support a recommendation. The [current photo route](../backend/src/visual.py) automatically proposes only path clutter and raised edges as binary findings. It preserves other visible objects as prompts.

## Development review

Twelve images contributed 40 photo–question pairs. Six bathrooms contributed five questions each. Three bedrooms and one kitchen contributed two each. Two additional views contributed only the path question. The collection includes furnished interiors and possible design renderings. It is a convenience sample with no independent household split.

AI-assisted review assigned 13 visible hazard candidates, seven negatives and 20 uncertain references. A positive for a missing rail means that no dedicated rail is apparent in the visible area. A photo cannot establish structural capacity or the absence of an aid outside the frame. Labels were extended after inspecting earlier outputs. No independent reviewer or clinical outcome was available.

| Strategy | TP | FP | FN | TN | Abstain on + / − | Unsupported + / − | Coverage | Detected / all positives |
| --- | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: |
| A · original overview | 0 | 0 | 1 | 1 | 12 / 6 | 0 / 2 | 10% | 0/13 |
| B · separate questions | 6 | 0 | 5 | 5 | 2 / 2 | 2 / 4 | 80% | 6/13 |
| C · shorter prompt | 3 | 0 | 8 | 7 | 2 / 0 | 0 / 9 | 90% | 3/13 |
| D · inventory then location | 1 | 0 | 12 | 7 | 0 / 0 | 1 / 9 | 100% | 1/13 |
| E · text examples | 0 | 0 | 13 | 7 | 0 / 0 | 0 / 10 | 100% | 0/13 |
| Mobile · automatic answers only | 2 | 0 | 0 | 0 | 11 / 7 | 1 / 0 | 10% | 2/13 |

The four cells count explicit answers against definite references. Coverage divides their sum by 20. Unsupported answers concern the other 20 uncertain references. They are reported separately. Precision is TP/(TP+FP). Recall on explicit answers is TP/(TP+FN). Operational recall also counts abstentions on positives as misses.

For B, six of eight alerts matched visible candidates, and two lacked enough evidence to score. Its conditional precision was 6/6, conditional recall 6/11 and operational recall 6/13. Marking six additional rail-absence labels uncertain again reduces B to zero scored hits. This sensitivity rules out choosing a winner from these figures alone.

For the mobile route only nine scorable pairs targeted fields it can answer automatically. It identified two instances of path clutter and abstained on the other seven. No doorway had an adequate reference. The user-assisted report and risk grades have no independent accuracy estimate.

All six runs used local Qwen3-VL 2B at temperature zero. First passes determine counts. Across three shuffled passes each strategy repeated all 12 binary/unknown answer vectors, including errors and abstentions. The historical strategies also differ in fields and output conventions. The 24 generated diagrams are separate [regression fixtures](../backend/eval/SYNTHETIC.md).

## Reproduction boundaries

- Run `cd backend && ../.venv/bin/python -m pytest tests/test_review.py tests/test_private_eval.py` to verify confusion counts, abstentions, zero denominators and repeated inputs without photos.
- [Offline review](../backend/eval/review.py) consumes private JSONL records and a reference table. The published summary excludes individual images, hashes, notes and predictions. Recomputing these particular observations requires the private records.
- For a new consented dataset follow the [local instructions](local-release.md). Use a reference reviewer who has not seen the predictions and split by household before prompt development.
