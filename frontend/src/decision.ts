import {
  assessment,
  type Person,
  type HomeReport,
  type Snapshot,
} from "./household";
import {
  samplePrice,
  dilemma,
  order,
  plan,
  priceBreak,
  tasks,
  type Draft,
  type Job,
} from "./planning";

export const policy = "whole-reserve-v3";
export function decideBudget(home: Snapshot, result: HomeReport, d: Draft) {
  const raw = tasks(home, result, d);
  const limit = d.limit ?? (d.currency === "USD" ? "400" : "2000");
  const cap = limit ? Number(limit) : undefined;
  const { jobs, question } = dilemma(
    raw,
    cap,
    d.answer,
    home.revision + "-" + result.resident_revision,
  );
  return { raw, limit, cap, jobs, question, local: plan(jobs, cap) };
}
export function allocationInput(jobs: Job[], limit?: number) {
  return {
    limit: limit ?? null,
    jobs: jobs.map(({ id, price, level, ready, locked, first, tie, need }) => ({
      id,
      price: price ?? null,
      level,
      ready,
      locked,
      first,
      tie,
      need,
    })),
  };
}

// Mirrors the wire representation, so a replay checks both solvers in cents.
export function expectedAllocation(
  jobs: Job[],
  cap: number | undefined,
  local: ReturnType<typeof plan>,
) {
  const eligible = jobs
    .filter((j) => j.ready && j.price !== undefined)
    .sort(order);
  return {
    cases: local.cases.map((c) => ({
      percent: c.percent,
      ids: [...c.ids],
      total_cents: Math.round(c.total * 100),
      remaining_cents:
        cap === undefined ? null : cap * 100 - Math.round(c.total * 100),
      deferred: eligible.filter((j) => !c.ids.has(j.id)).map((j) => j.id),
      protected: [...c.protectedIds],
      reserved_cents: Math.round(c.reserved * 100),
      urgent_gap_cents: Math.round(c.urgentGap * 100),
      required_gap_cents: Math.round(c.requiredGap * 100),
      pending_locks: c.pendingLocks,
      pending_urgent: c.pendingUrgent,
    })),
    unpriced: jobs
      .filter((j) => j.price === undefined)
      .map((j) => j.id)
      .sort(),
    excluded: jobs
      .filter((j) => j.price !== undefined && !j.ready)
      .map((j) => j.id)
      .sort(),
  };
}

export function decisionRecord(home: Snapshot, result: HomeReport, d: Draft) {
  const { raw, cap, jobs, question, local } = decideBudget(home, result, d);
  const now = local.cases[1];
  const before = plan(raw, cap).cases[1];
  return {
    policy,
    currency: d.currency ?? "CNY",
    checks: Object.fromEntries(
      home.spaces.map((s) => [s.id, result.reports[s.id].checks]),
    ),
    preference: question
      ? {
          options: question.options.map((j) => j.id),
          pick: question.pick ?? null,
          answered: question.pick !== undefined,
        }
      : null,
    before: [...before.ids],
    input: allocationInput(jobs, cap),
    output: expectedAllocation(jobs, cap, local),
    ledger: [...jobs].sort(order).map((j) => ({
      ...j,
      quoteSource: d.prices?.[j.id]
        ? "family"
        : d.prices?.[j.id] === undefined && samplePrice(d, j.id) !== undefined
          ? "sample"
          : j.reference !== undefined
            ? "reference"
            : "none",
      disposition:
        j.price === undefined
          ? "unpriced"
          : !j.ready
            ? "excluded"
            : now.ids.has(j.id)
              ? "selected"
              : now.protectedIds.has(j.id)
                ? now.pendingUrgent.length || now.urgentGap
                  ? "reserved_for_urgent"
                  : "reserved_for_priority"
                : "over_budget",
      change:
        before.ids.has(j.id) === now.ids.has(j.id)
          ? "unchanged"
          : now.ids.has(j.id)
            ? "added"
            : "removed",
    })),
    sensitivity: {
      stable: [...local.stable],
      changes: local.changes,
      individual:
        cap === undefined
          ? []
          : jobs.flatMap((j) => {
              const change = priceBreak(jobs, j.id, cap);
              return change ? [{ id: j.id, ...change }] : [];
            }),
    },
  };
}

// Explicit developer export only. No label, image, original family note or network address.
export function downloadDecision(
  home: Snapshot,
  person: Person,
  result: HomeReport,
  d: Draft,
  source: string,
) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const file = {
    format: 1,
    trace_id: id,
    created: new Date().toISOString(),
    source,
    roomTraces: Object.fromEntries(
      home.spaces.map((s) => [s.id, result.reports[s.id].trace_id]),
    ),
    origins: Object.fromEntries(
      home.spaces.map((s) => [s.id, s.origins ?? {}]),
    ),
    markers: home.spaces.map((s) => ({
      id: s.id,
      frames: s.frames?.map(({ marks, number }) => ({ marks, number })),
    })),
    assessment: assessment(home, person),
    draft: d,
    decision: decisionRecord(home, result, d),
  };
  const a = document.createElement("a");
  a.download = "decision-" + id + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

type AllocationResult = ReturnType<typeof expectedAllocation>;
export function allocationMatches(
  expected: AllocationResult,
  remote: AllocationResult,
) {
  return (
    JSON.stringify(expected.unpriced) === JSON.stringify(remote.unpriced) &&
    JSON.stringify(expected.excluded) === JSON.stringify(remote.excluded) &&
    remote.cases?.length === expected.cases.length &&
    expected.cases.every((c, i) =>
      Object.entries(c).every(
        ([key, value]) =>
          JSON.stringify(remote.cases[i]?.[key as keyof typeof c]) ===
          JSON.stringify(value),
      ),
    )
  );
}
