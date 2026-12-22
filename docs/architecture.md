# Household assessment architecture

The mobile entry point is [src.mobile](../backend/src/mobile.py). React owns the session. FastAPI serves the built app, validates inputs and evaluates the matrix. Family observations and budget changes have different lifetimes.

```mermaid
flowchart LR
    A[Photo or manual entry] --> B[Reviewed room facts]
    T[Family note] --> B
    B --> D[Assessment matrix]
    C[Resident profile and activities] --> D
    D --> E[Graded tasks]
    E --> F[Household plan]
    Q[Quotes and preferences] --> F
    F --> G[Three price scenarios]
    F --> H[Optional local snapshot]
    H -. replay .-> D
```

## Request boundaries

| Operation | Input | Result |
| --- | --- | --- |
| POST /api/v1/photo | Resized image and room, optionally a consented provider | Retake, ready, review or fallback. No budget decision. |
| POST /api/v2/family-note | Text and room | Candidate facts. The family accepts or resolves differences. |
| POST /api/v2/assessment | Home snapshot, resident and activities map, including an empty map | Per-room checks with rule IDs, evidence, basis and grade. No allocation. |
| POST /api/v2/allocation | Anonymous tasks and one limit | Selected and deferred IDs, held funds and shortfall at 70%, 100% and 130% of quotes. |

The [household request builder](../frontend/src/household.ts) strips photo metadata, free text and the display name. A new resident reuses observations and gets a separate budget draft. Changing a quote does not call the model or regrade the home. The active session clears on reload.

### Compatibility boundary

The bathroom shortcut uses the earlier YAML catalogue and per-room example solver. It omits the activities map and supplies a budget for each room. For existing clients, a request containing both activities and legacy budgets uses the matrix and ignores budget amounts. Clients reading a room-specific plan must use the example path. Adding a second room exits that path. The [developer API](../backend/src/api.py) and CLI have separate logging behavior. Keep them private.

## What becomes a task

The matrix maps room types to rule families. One rule may produce multiple checks. W08 evaluates access to help at the toilet and in the shower separately. If the user confirms one device covers both, the plan bills one task in that bathroom, retains both evidence IDs and uses the higher grade. A different bathroom has its own device and quote.

The browser promotes active grades 1–3 to tasks. Zero, unknown, unanswered and inapplicable checks cannot silently become purchases. Reference amounts and confirmed quotes remain distinguishable. A zero quote is valid. An absent quote carries no estimated cost unless a reference amount exists.

## Allocation and its limits

1. Fund grade 3 first, then user-protected items, then automatic suggestions. Within each group, sort by descending grade, same-grade preference and functional need, then increasing cost and stable identifiers. The cheapest prefix minimizes cost for a fixed count *within that subgroup*. A household preference can reduce total item count.
2. For a finite budget, protect outstanding grade 3 work first. Pending urgent quotes also hold the remaining funds. Once urgent work is funded, protect the remaining selected items. A missing quote or shortfall in this group pauses other paid suggestions. User selections do not alter risk grades. Free actions still fit. If the limit is blank, price all eligible work and display pending items separately.
3. The client tests up to 14 activity types for one-for-one alternatives within the same non-urgent grade. Suppress the question if it would displace multiple projects or leave urgent work outstanding. The user can keep the original plan.
4. The browser computes a responsive local result. The Python endpoint independently checks the three scenarios. The browser displays its local plan even if the service is unavailable or disagrees. The export records verification status. The assessment step itself still requires FastAPI.

One server allocation takes O(n log n) time and O(n) space for n tasks. The client does additional work for preference trials, continuous price sensitivity and individual quote boundaries. Integer yuan inputs are scaled into cents for scenario comparisons. With a common multiplier m, a budget B buys the same integer-priced basket as floor(B/m) at base prices. The client visits capacity changes to find stable items, including changes between endpoints. This model does not estimate a clinical effect or solve construction dependencies.

## Reproduction and data handling

[Replay](紧急资金与决策回放.md) starts from accepted structured facts. It checks the chosen rule results, task membership, household preference and price outcomes against the same policy version. The current policy is `whole-reserve-v3`. Older snapshots with a global shared-device flag require the older implementation. No photos or raw notes are in the export. Clinical and financial details can still be sensitive.

[Vision evaluation](../backend/eval/local.py) uses the first pass for classification and three passes for stability. Positive means hazard present. Conditional precision and recall use classified cases. Operational recall also counts abstentions on positive labels as misses. The operational false-positive denominator includes abstained negatives. Household overlap and repeated file paths are rejected. Different copies of the same photograph still require dataset review.

[Original design](Age-Friendly_Home_System_Architecture_and_Engineering_Specification_V1.0.md) · [Assessment catalogue](长者能力与住宅环境交叉评估矩阵_V1.1.md) · [Budget question review](预算追问与工程核查_V2.1.md) · [Local checks](local-release.md)
