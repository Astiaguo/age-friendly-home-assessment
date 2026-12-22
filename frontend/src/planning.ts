import { tr } from "./locale";
import { plain } from "./language";
import { labelFor, type HomeReport, type Snapshot } from "./household";

export type Currency = "USD" | "CNY";
type Amounts = {
  limit?: string;
  prices?: Record<string, string>;
  ready?: Record<string, boolean>;
};
export type Draft = {
  currency?: Currency;
  books?: Partial<Record<Currency, Amounts>>;
  examples?: Partial<Record<Currency, Record<string, string>>>;

  answer?: { key: string; pick: string | null };
  limit?: string;
  shared?: Record<string, boolean>;
  prices?: Record<string, string>;
  locked?: Record<string, boolean>;
  first?: Record<string, boolean>;
  ready?: Record<string, boolean>;
};
export function switchCurrency(d: Draft, currency: Currency): Draft {
  const from = d.currency ?? "CNY";
  if (from === currency) return d;
  const books = {
    ...d.books,
    [from]: { limit: d.limit, prices: d.prices, ready: d.ready },
  };
  const saved = books[currency];
  return {
    ...d,
    currency,
    books,
    limit:
      saved?.limit ??
      (d.examples ? (currency === "USD" ? "160" : "800") : undefined),
    prices: saved?.prices,
    ready: saved?.ready,
    answer: undefined,
  };
}
export function samplePrice(d: Draft, id: string) {
  return d.examples?.[d.currency ?? "CNY"]?.[id];
}
export type Job = {
  activity?: string;
  members?: string[];
  id: string;
  name: string;
  locked?: boolean;
  first?: boolean;
  tie?: string;
  rooms?: string[];
  level: number;
  need?: number;
  price?: number;
  ready: boolean;
  reference?: number;
};
const activities: Record<string, string> = {
  T05: tr("过门槛"),
  T06: tr("在屋里走动"),
  T07: tr("开门关门"),
  T08: tr("坐下换鞋"),
  T10: tr("夜里起身走动"),
  T11: tr("够到开关或插座"),
  R01: tr("上下床"),
  R06: tr("从椅子上站起来"),
  W09: tr("坐着用洗手台"),
  K04: tr("看清切菜或做饭的位置"),
  Y02: tr("晾衣服"),
  W02: tr("从马桶上起身"),
  W04: tr("进出淋浴区"),
  W05: tr("站着洗澡"),
};
const references: Record<string, number> = {
  T10: 200,
  W02: 600,
  W04: 600,
  W05: 500,
  W08: 600,
};
export function canShare(result: HomeReport, room: string) {
  return (
    result.reports[room].checks.filter(
      (r) => r.rule === "W08" && Number(r.status) > 0,
    ).length > 1
  );
}
export function tasks(home: Snapshot, result: HomeReport, d: Draft) {
  const jobs = new Map<string, Job>();
  for (const s of home.spaces)
    for (const r of result.reports[s.id].checks) {
      const level = Number(r.status);
      if (!(level > 0)) continue;
      const member = s.id + "-" + r.id;
      const shared =
        r.rule === "W08" && d.shared?.[s.id] && canShare(result, s.id);
      const id = shared ? s.id + "-W08-shared" : member;
      const reference =
        d.currency === "USD" || d.examples ? undefined : references[r.rule];
      const input = d.prices?.[id] ?? samplePrice(d, id);
      const prior = jobs.get(id);
      jobs.set(id, {
        id,
        members: [...(prior?.members ?? []), member],
        activity: activities[r.rule],
        locked: !!d.locked?.[id],
        first: d.first?.[id] ?? false,
        tie: r.id + "-" + s.room,
        name:
          labelFor(home, s) +
          " · " +
          (shared
            ? tr("共用呼叫器")
            : r.rule === "W08"
              ? tr(r.title)
              : (plain[r.rule]?.[1] ?? tr(r.title))),
        rooms: [...new Set([...(prior?.rooms ?? []), s.id])],
        need: Math.max(prior?.need ?? 0, r.need ?? 0),
        level: Math.max(level, prior?.level ?? 0),
        reference,
        price: input ? Number(input) : reference,
        ready: d.locked?.[id]
          ? true
          : (d.ready?.[id] ??
            (!!input || (reference !== undefined && r.rule === "T10"))),
      });
    }
  return [...jobs.values()].sort(
    (a, b) => b.level - a.level || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
export function order(a: Job, b: Job) {
  const left = a.tie ?? a.id,
    right = b.tie ?? b.id;
  return (
    Number(b.level === 3) - Number(a.level === 3) ||
    Number(!!b.locked) - Number(!!a.locked) ||
    b.level - a.level ||
    Number(!!b.first) - Number(!!a.first) ||
    (b.need ?? 0) - (a.need ?? 0) ||
    (a.price ?? Infinity) - (b.price ?? Infinity) ||
    (left < right
      ? -1
      : left > right
        ? 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0)
  );
}
function solver(jobs: Job[], limit?: number) {
  const eligible = jobs
    .filter((j) => j.ready && j.price !== undefined)
    .sort(order);
  const pendingUrgent = jobs
    .filter((j) => j.level === 3 && (!j.ready || j.price === undefined))
    .map((j) => j.id)
    .sort();
  const urgent = eligible.reduce(
    (sum, j) => sum + (j.level === 3 ? j.price! : 0),
    0,
  );
  const mandatory =
    urgent +
    eligible.reduce(
      (sum, j) => sum + (j.locked && j.level !== 3 ? j.price! : 0),
      0,
    );
  const pendingLocks = jobs
    .filter(
      (j) => j.locked && j.level !== 3 && (!j.ready || j.price === undefined),
    )
    .map((j) => j.id)
    .sort();
  function scenario(percent: number, cap = limit ?? Infinity) {
    const gapCents = Math.max(0, urgent * percent - cap * 100);
    const requiredGap = Math.max(0, mandatory * percent - cap * 100);
    const urgentHold =
      Number.isFinite(cap) && (gapCents > 0 || pendingUrgent.length > 0);
    const hold =
      urgentHold ||
      (Number.isFinite(cap) && (requiredGap > 0 || pendingLocks.length > 0));
    const protectedIds = new Set<string>();
    let cents = 0;
    let nextCap = Infinity;
    const ids = new Set<string>();
    for (const j of eligible) {
      const cost = j.price! * percent;
      if (hold && j.level < 3 && (urgentHold || !j.locked) && cost) {
        protectedIds.add(j.id);
        continue;
      }
      if (cents + cost <= cap * 100) {
        ids.add(j.id);
        cents += cost;
      } else {
        // First skipped prefix that could fit if purchasing power increased.
        nextCap = Math.min(nextCap, (cents + cost) / 100);
      }
    }
    return {
      percent,
      ids,
      nextCap,
      total: cents / 100,
      hold,
      protectedIds,
      pendingUrgent,
      reserved: hold ? (cap * 100 - cents) / 100 : 0,
      pendingLocks,
      requiredGap: requiredGap / 100,
      urgentGap: gapCents / 100,
    };
  }
  return scenario;
}
export function plan(jobs: Job[], limit?: number) {
  const listed = jobs.reduce((sum, j) => sum + (j.price ?? 0), 0);
  const scenario = solver(jobs, limit);
  const cases = [70, 100, 130].map((percent) => scenario(percent));
  // With whole-yuan costs a fixed greedy selection survives down to its sum.
  // Jump to the next smaller capacity, including interior changes of lower grades.
  const stable = new Set(cases[1].ids);
  if (limit !== undefined) {
    const low = Math.floor((limit * 10) / 13);
    let cap = Math.floor((limit * 10) / 7);
    while (cap >= low && stable.size) {
      const pick = scenario(100, cap);
      for (const id of stable) if (!pick.ids.has(id)) stable.delete(id);
      cap = pick.total - 1;
    }
  }
  // Uniform price changes preserve order. For base selection cost S and
  // first affordable skipped prefix D, the same basket holds on [S,D).
  const base = cases[1];
  function boundary(cap: number, fraction: number, direction: "up" | "down") {
    const next = scenario(100, cap);
    return {
      direction,
      percent: fraction * 100,
      removed: jobs.filter((j) => base.ids.has(j.id) && !next.ids.has(j.id)),
      added: jobs.filter((j) => !base.ids.has(j.id) && next.ids.has(j.id)),
    };
  }
  const changes = [];
  if (limit !== undefined) {
    if (base.total && limit * 10 < base.total * 13)
      changes.push(
        boundary(base.total - 1, (limit - base.total) / base.total, "up"),
      );
    if (limit * 10 >= base.nextCap * 7)
      changes.push(
        boundary(base.nextCap, (base.nextCap - limit) / base.nextCap, "down"),
      );
  }
  return {
    changes,
    stable,
    listed,
    gap: limit === undefined ? undefined : Math.max(0, listed - limit),
    cases,
  };
}

// One quote varies in whole yuan. The other quotes and the budget stay fixed.
// A cheaper selected job moves earlier within its grade and cannot lose its
// place. Its inclusion boundary is therefore searchable even across price ties.
export function priceBreak(jobs: Job[], id: string, limit: number) {
  const item = jobs.find((j) => j.id === id);
  if (!item?.ready || item.price === undefined) return;
  const base = solver(jobs, limit)(100);
  const at = (price: number) =>
    solver(
      jobs.map((j) => (j.id === id ? { ...j, price } : j)),
      limit,
    )(100);
  const chosen = base.ids.has(id);
  if (!chosen && !at(0).ids.has(id)) return;
  let lo = chosen ? item.price : 0;
  let hi = chosen ? item.price + limit - base.total + 1 : item.price;
  // For a selected item the unchanged basket also needs to fit. A costlier
  // selected item can only displace another once the original sum exceeds B.
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (at(mid).ids.has(id)) lo = mid;
    else hi = mid;
  }
  const price = chosen ? hi : lo;
  const next = at(price);
  return {
    price,
    chosen,
    total: next.total,
    removed: jobs.filter((j) => base.ids.has(j.id) && !next.ids.has(j.id)),
    added: jobs.filter((j) => !base.ids.has(j.id) && next.ids.has(j.id)),
  };
}

// Probe actual whole-home allocations. A preference never changes the risk grade.
export function dilemma(
  jobs: Job[],
  limit?: number,
  answer?: Draft["answer"],
  revision = "",
) {
  if (!limit) return { jobs };
  const base = solver(jobs, limit)(100);
  // A preference cannot resolve an unfunded urgent need.
  if (base.hold) return { jobs };
  const marked = new Set(
    jobs
      .filter((j) => j.first && j.ready && j.price !== undefined)
      .map((j) => j.level),
  );
  const candidates = jobs
    .filter(
      (j) =>
        !j.locked &&
        j.activity &&
        j.level < 3 &&
        j.ready &&
        !marked.has(j.level) &&
        j.price !== undefined &&
        j.price > 0 &&
        j.price <= limit,
    )
    .sort(order);
  const promote = (id: string) =>
    jobs.map((j) => (j.id === id ? { ...j, first: true } : j));
  const options: Job[] = [];
  for (const j of candidates) {
    if (base.ids.has(j.id)) continue;
    if (options.length && options[0].level !== j.level) break;
    const next = solver(promote(j.id), limit)(100);
    if (!next.ids.has(j.id)) continue;
    // Ask about exactly the change shown, including any effects in other rooms.
    const lost = jobs.filter((k) => base.ids.has(k.id) && !next.ids.has(k.id));
    if (lost.length !== 1 || next.ids.size !== base.ids.size) continue;
    const other = lost[0];
    if (
      !other.activity ||
      other.level !== j.level ||
      other.activity === j.activity
    )
      continue;
    if (
      options.length &&
      (options[0].id !== other.id ||
        options.some((k) => k.activity === j.activity))
    )
      continue;
    if (!options.length) options.push(other);
    options.push(j);
    if (options.length === 3) break;
  }
  if (!options.length) return { jobs };
  const key = JSON.stringify([
    revision,
    limit,
    jobs.map((j) => [j.id, j.price, j.ready, j.locked, j.need, j.level]).sort(),
    options.map((j) => [j.id, j.level, j.need]).sort(),
  ]);
  const pick = answer?.key === key ? answer.pick : undefined;
  const chosen = options.find((j) => j.id === pick);
  return {
    jobs: chosen ? promote(chosen.id) : jobs,
    question: { key, options, pick, chosen },
  };
}
