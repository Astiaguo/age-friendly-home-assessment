import { allocationMatches, expectedAllocation } from "../src/decision";
import { test, expect } from "@playwright/test";
import { dilemma, tasks, plan, priceBreak } from "../src/planning";
import type { HomeReport, Snapshot } from "../src/household";
const home = { spaces: [{ id: "a", room: "bathroom" }] } as Snapshot;
function make(keys: string[]) {
  return {
    reports: {
      a: {
        checks: keys.map((id) => ({
          id,
          title: id,
          rule: id.slice(0, 3),
          status: 2,
        })),
      },
    },
  } as unknown as HomeReport;
}
test("whole home planning boundaries", () => {
  const keys = ["T10", "W02", "W04", "W05"];
  for (const [i, n] of [1, 2, 4, 2].entries()) {
    const jobs = tasks(
      home,
      make(i === 3 ? ["T10", "W05"] : keys.slice(0, n)),
      {},
    );
    expect(plan(jobs).listed).toBe([200, 800, 1900, 700][i]);
  }
  const c = tasks(home, make(keys), {});
  expect(
    [0, 1000, 1899, 1900, 2500, undefined].map((b) => plan(c, b).gap),
  ).toEqual([1900, 900, 1, 0, 0, undefined]);
  expect(plan(c).cases[1].total).toBe(200);
  const w = make(["W08", "W08b"]);
  expect(plan(tasks(home, w, {})).listed).toBe(1200);
  expect(plan(tasks(home, w, { shared: { a: true } })).listed).toBe(600);
  const free = tasks(home, make(["W02", "T01"]), {
    prices: { "a-W02": "0" },
    ready: { "a-W02": true, "a-T01": true },
  });
  expect([...plan(free, 0).stable]).toEqual(["a-W02"]);
});
test("interior sensitivity and independent tasks", () => {
  const jobs = [110, 10].map((price, i) => ({
    price,
    id: String(i),
    name: "",
    ready: true,
    level: i === 0 ? 2 : 1,
    need: 2 - i,
  }));
  const p = plan(jobs, 100);
  expect(p.cases.every((c) => c.ids.has("1"))).toBeTruthy();
  expect(p.stable.has("1")).toBeFalsy();
});
test("quote on narrow phone", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.getByText("先看浴室示例").click();
  await page.getByText("按家人情况评估").click();
  await expect(page.locator("article").first()).toBeVisible();
  await expect(page.getByText(/¥|预算|报价|试算/)).toHaveCount(0);
  await expect(page.locator(".track i.on")).toHaveCount(5);
  await page.getByText("下一步").click();
  await expect(page.locator(".track i.on")).toHaveCount(6);
  await page.getByLabel("全屋预算（元）").fill("100");
  await page.getByText("填写或修改报价").click();
  await page.getByLabel("报价（元）").first().fill("99");
  await expect(page.getByRole("checkbox").first()).toBeChecked();
  await page
    .locator(".quotes")
    .screenshot({ path: info.outputPath("quotes.png") });
  await expect(page.getByText("预计花费 ¥99")).toBeVisible();
  await page.getByText("报价 ±30% 试算").click();
  await expect(page.getByText(/涨价 30% · ¥0/)).toBeVisible();
  await expect(page.getByText("预算仍是 ¥100，只调整报价。")).toBeVisible();
  await expect(page.getByText(/单项报价变多少/)).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
test("sample costs, order independence, and 42 tasks", () => {
  const jobs = [40, 180, 160, 120, 35, 0].map((price, i) => ({
    price,
    id: String(i),
    name: "",
    ready: true,
    level: i < 4 ? 2 : 1,
  }));
  expect(plan(jobs, 300).cases[1].total).toBe(195);
  expect(plan(jobs.reverse(), 400).cases[1].total).toBe(355);
  const many = Array.from({ length: 42 }, (_, i) => ({
    ...jobs[i % 6],
    id: String(i),
  }));
  expect(plan(many, 1500)).toEqual(plan(many.reverse(), 1500));
});
test("one price changes the basket at the first whole-yuan boundary", () => {
  const jobs = [600, 200].map((price, i) => ({
    id: String(i),
    price,
    level: 3 - i,
    ready: true,
    name: String(i),
  }));
  expect(priceBreak(jobs, "0", 850)).toMatchObject({
    price: 651,
    total: 651,
    removed: [jobs[1]],
  });
  const tied = jobs.map((j) => ({ ...j, level: 2 }));
  expect(priceBreak(tied, "1", 700)?.price).toBe(600);
  expect(priceBreak(tied, "0", 700)?.price).toBe(500);
});
test("compare price breakpoints to exhaustive repricing", () => {
  for (let n = 0; n < 25; n++) {
    const jobs = Array.from({ length: 7 }, (_, i) => ({
      id: String(i),
      price: (n * 13 + i * 7) % 19,
      level: 1 + ((i + n) % 3),
      ready: true,
      name: String(i),
    }));
    const base = plan(jobs, n).cases[1];
    for (const j of jobs) {
      const direction = base.ids.has(j.id) ? 1 : -1;
      let first;
      for (
        let p = j.price + direction;
        p >= 0 && p <= Math.max(j.price, n + 1);
        p += direction
      ) {
        const pick = plan(
          jobs.map((k) => (k === j ? { ...k, price: p } : k)),
          n,
        ).cases[1];
        if (jobs.some((k) => pick.ids.has(k.id) !== base.ids.has(k.id))) {
          first = p;
          break;
        }
      }
      expect(priceBreak(jobs, j.id, n)?.price).toBe(first);
    }
  }
});
test("four bathroom quotes survive step six, shortfall and return", async ({
  page,
}) => {
  await page.goto("/");
  const click = async (text: string) =>
    page.getByText(text, { exact: true }).click();
  await click("先看浴室示例");
  await click("按家人情况评估");
  await click("补充长者使用情况");
  await click("出入与通行");
  await page
    .getByLabel("通道", { exact: true })
    .selectOption({ label: "符合日常使用需求" });
  await click("如厕与洗浴");
  for (const name of ["如厕起坐", "如厕支撑", "水流与排水"])
    await page.getByLabel(name, { exact: true }).selectOption({ index: 1 });
  await click("保存使用情况并重新评估");
  await click("下一步");
  const budget = page.getByLabel("全屋预算（元）");
  await budget.fill("1250");
  await click("填写或修改报价");
  const quotes = [
    ["装夜灯", "150"],
    ["调整马桶高度", "300"],
    ["装扶手", "600"],
    ["改善排水", "200"],
  ];
  const field = (title: string) =>
    page
      .locator(".whole section")
      .filter({ has: page.getByRole("heading", { name: new RegExp(title) }) })
      .getByLabel("报价（元）");
  for (const [title, value] of quotes) await field(title).fill(value);
  await expect(page.getByText("全屋预计花费 ¥1250")).toBeVisible();
  await expect(page.getByText("单间估价")).toHaveCount(0);
  await expect(page.getByText(/全屋 4 项 · 合计 ¥1250/)).toBeVisible();
  await page.getByRole("slider").fill("1000");
  await expect(page.getByText(/还差 ¥250/)).toBeVisible();
  await expect(page.getByText(/超出预算/).first()).toBeVisible();
  await expect(page.locator(".selected-jobs")).toContainText("装扶手");
  const button = page
    .locator(".quote-item")
    .filter({ hasText: "调整马桶高度" })
    .getByRole("button", { name: "优先保障" });
  await expect(page.locator(".deferred-jobs")).toContainText("调整马桶高度");
  const call = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v2/allocation") &&
      r
        .request()
        .postDataJSON()
        .jobs.some((j: { locked: boolean }) => j.locked),
  );
  await button.click();
  expect((await (await call).json()).cases[1].ids).toContain("s1-W01");
  await expect(page.locator(".selected-jobs")).toContainText("调整马桶高度");
  await button.click();

  for (const [title, value] of quotes)
    await expect(field(title)).toHaveValue(value);
  await field("改善排水").fill("250");
  await click("上一步");
  await click("下一步");
  await expect(budget).toHaveValue("1000");
  await click("填写或修改报价");
  await expect(field("改善排水")).toHaveValue("250");
  await expect(page.getByText(/合计 ¥1300/)).toBeVisible();

  await expect(page.getByRole("slider")).toHaveAttribute("max", "20000");
  await field("调整马桶高度").fill("800");
  await field("装扶手").fill("450");
  await field("改善排水").fill("100");
  await field("装夜灯").fill("50");
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v2/allocation") &&
      r.request().postDataJSON().limit === 600,
  );
  await budget.fill("600");
  const allocation = await (await response).json();
  expect(allocation.cases[1].total_cents).toBe(60000);
  await click("填写或修改报价");
  await expect(page.getByText(/合计 ¥1400.*还差 ¥800/)).toBeVisible();
  const selected = page.locator(".selected-jobs");
  await expect(selected.locator(".allocation-line")).toHaveCount(3);
  await expect(selected).not.toContainText("调整马桶高度");
  await expect(page.locator(".deferred-jobs")).toContainText("调整马桶高度");
  await budget.fill("5000");
  await expect(selected.locator(".allocation-line")).toHaveCount(4);
  await expect(page.getByText("剩余 ¥3600")).toBeVisible();
  await budget.fill("25000");
  await expect(page.getByRole("slider")).toHaveValue("25000");
});
test("room order does not resolve price ties", () => {
  for (const order of [
    ["bedroom", "bathroom"],
    ["bathroom", "bedroom"],
  ]) {
    const h = {
      spaces: order.map((room, i) => ({ room, id: "s" + i })),
    } as Snapshot;
    const r = {
      reports: { s0: make(["T10"]).reports.a, s1: make(["T10"]).reports.a },
    } as unknown as HomeReport;
    const jobs = tasks(h, r, {});
    const winner = jobs.find((j) => plan(jobs, 200).cases[1].ids.has(j.id));
    expect(winner?.tie).toBe("T10-bathroom");
  }
});

test("uniform price thresholds include exact discount but exclude exact affordable rise", () => {
  const jobs = [600, 200].map((price, i) => ({
    id: String(i),
    name: String(i),
    level: 2 - i,
    ready: true,
    price,
  }));
  const up = plan(jobs, 1000);
  expect(up.changes[0].percent).toBe(25);
  expect(up.changes[0].removed).toEqual([jobs[1]]);
  expect([...up.stable]).toEqual(["0"]);
  expect(plan(jobs, 1040).changes).toEqual([]);
  expect(plan(jobs, 560).changes[0].added).toEqual([jobs[0]]);
  expect(plan(jobs, 800).changes[0].percent).toBe(0);
  expect(plan(jobs).changes).toEqual([]);
  expect(plan(jobs, 0).changes).toEqual([]);
});

test("ask only about feasible same-grade switches, without overriding manual preferences", () => {
  const pair = [500, 600].map((price, i) => ({
    id: String(i),
    name: String(i),
    activity: String(i),
    level: 2,
    price,
    ready: true,
  }));
  for (const cap of [undefined, 0, 499, 500, 599, 1100, 5000])
    expect(dilemma(pair, cap).question).toBeUndefined();
  for (const patch of [
    { level: 1 },
    { ready: false },
    { price: undefined },
    { first: true },
    { price: 0 },
    { activity: undefined },
  ])
    expect(
      dilemma([pair[0], { ...pair[1], ...patch }], 600).question,
    ).toBeUndefined();
  const { key } = dilemma(pair, 600).question!;
  for (const pick of ["0", "1", null]) {
    const answer = { key, pick };
    const result = dilemma(pair, 600, answer);
    expect([...plan(result.jobs, 600).cases[1].ids]).toEqual([pick ?? "0"]);
    expect(
      dilemma(pair, 600, answer, "changed").question?.pick,
    ).toBeUndefined();
    expect(dilemma(pair, 1100, answer).jobs).toEqual(pair);
  }
  const high = { ...pair[0], id: "urgent", level: 3, price: 100 };
  expect(dilemma([high, ...pair], 600).question).toBeUndefined();
  expect(
    dilemma(
      [...pair, { ...pair[0], id: "manual", first: true, price: 50 }],
      650,
    ).question,
  ).toBeUndefined();
});

test("activity prompts match the reviewed catalogue and swap only one item across rooms", () => {
  const keys = "T05 T06 T07 T08 T10 T11 R01 R06 W02 W04 W05 W09 K04 Y02".split(
    " ",
  );
  const list = tasks(home, make(keys), {});
  for (const job of list) {
    expect(job.activity).toBeTruthy();
    const a = { ...job, ready: true, price: 500 };
    const b = { ...a, id: "room-b", activity: "other", price: 600 };
    const q = dilemma([a, b], 600).question!;
    expect(q.options.map((j) => j.id)).toEqual([a.id, b.id]);
    const alt = dilemma([a, b], 600, { key: q.key, pick: b.id });
    expect([...plan(alt.jobs, 600).cases[1].ids]).toEqual([b.id]);
    expect(
      dilemma([a, { ...b, activity: a.activity }], 600).question,
    ).toBeUndefined();
    const extra = { ...b, id: "extra", level: 1, price: 100 };
    expect(dilemma([a, b, extra], 600).question).toBeUndefined();
    expect(
      dilemma([a, b, { ...extra, price: 800, level: 3 }], 600).question,
    ).toBeUndefined();
    expect(
      dilemma(
        [a, b].map((j) => ({ ...j, level: 3 })),
        600,
      ).question,
    ).toBeUndefined();
  }
});

test("urgent reserves also apply offline, including repricing and unpriced work", () => {
  const jobs = [800, 200, 0].map((price, i) => ({
    id: String(i),
    name: String(i),
    level: i ? 1 : 3,
    price,
    ready: true,
  }));
  const [low, base, high] = plan(jobs, 600).cases;
  expect([...base.ids]).toEqual(["2"]);
  expect(base.reserved).toBe(600);
  expect(base.urgentGap).toBe(200);
  expect(high.urgentGap).toBe(440);
  expect(low.hold).toBeFalsy();
  expect(plan(jobs, 1000).cases[1].total).toBe(1000);
  const pending = [...jobs, { ...jobs[0], id: "u", price: undefined }];
  expect(plan(pending, 1000).cases[1].reserved).toBe(200);
  expect(plan(pending).cases[1].total).toBe(1000);
});

test("a shared call device only covers the confirmed bathroom", () => {
  const rooms = {
    ...home,
    spaces: [...home.spaces, { ...home.spaces[0], id: "b" }],
  };
  const report = make(["W08", "W08b"]);
  report.reports.b = report.reports.a;
  const jobs = tasks(rooms, report, {
    shared: { a: true },
    prices: { "a-W08-shared": "470" },
  });
  expect(jobs.map((j) => j.id)).toEqual(["a-W08-shared", "b-W08", "b-W08b"]);
  expect(jobs[0].members).toEqual(["a-W08", "a-W08b"]);
  expect(plan(jobs).listed).toBe(1670);
  expect(tasks(rooms, report, { shared: { a: true, b: true } })).toHaveLength(
    2,
  );
});

test("verification includes missing quotes and excluded work", () => {
  const e = expectedAllocation([], 600, plan([], 600));
  expect(allocationMatches(e, e)).toBe(true);
  expect(allocationMatches(e, { ...e, unpriced: ["unknown"] })).toBe(false);
  expect(allocationMatches(e, { ...e, excluded: ["deferred"] })).toBe(false);
});

test("funding locks across rooms, unknown prices and multiple locks", () => {
  const work = [
    {
      id: "bath",
      name: "bath",
      level: 1,
      locked: true,
      price: 600,
      ready: true,
    },
    { id: "bed", name: "bed", level: 2, price: 200, ready: true },
    { id: "free", name: "free", level: 1, price: 0, ready: true },
  ];
  const [low, base, high] = plan(work, 600).cases;
  expect([...base.ids]).toEqual(["bath", "free"]);
  expect(low.ids.has("bath")).toBeTruthy();
  expect(high.requiredGap).toBe(180);
  expect(high.reserved).toBe(600);
  expect([...high.ids]).toEqual(["free"]);
  const pending = plan(
    [{ ...work[0], price: undefined }, ...work.slice(1)],
    800,
  ).cases[1];
  expect(pending.pendingLocks).toEqual(["bath"]);
  expect(pending.reserved).toBe(800);
  const both = plan(
    work.map((j) => ({ ...j, locked: true })),
    700,
  ).cases[1];
  expect(both.requiredGap).toBe(100);
  expect(both.total + both.reserved).toBe(700);
  expect(
    plan(
      work.map((j) => ({ ...j, locked: false })),
      600,
    ).cases[1].ids.has("bed"),
  ).toBeTruthy();
});
