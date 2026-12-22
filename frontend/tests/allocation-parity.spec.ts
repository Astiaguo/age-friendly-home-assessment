import { test, expect } from "@playwright/test";
import { plan } from "../src/planning";
import { allocationInput, expectedAllocation } from "../src/decision";
test("seeded whole-home plans agree with the Python service", async ({
  request,
}) => {
  let seed = 10203;
  const rand = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 60; i++) {
    const jobs = Array.from({ length: 1 + rand(9) }, (_, j) => ({
      id: "j" + j,
      name: "item",
      level: 1 + rand(3),
      price: rand(12) ? rand(40) : undefined,
      need: rand(3),
      locked: !rand(3),
      ready: !!rand(7),
      first: !rand(8),
    }));
    const cap = rand(100),
      p = plan(jobs, cap);
    for (const c of p.cases) {
      expect(c.total).toBeLessThanOrEqual(cap);
      if (c.requiredGap || c.pendingLocks.length || c.pendingUrgent.length)
        expect(
          jobs.some(
            (j) => j.level < 3 && !j.locked && j.price && c.ids.has(j.id),
          ),
        ).toBe(false);
    }
    const res = await request.post("/api/v2/allocation", {
      data: allocationInput(jobs, cap),
    });
    expect(await res.json()).toEqual(expectedAllocation(jobs, cap, p));
  }
});
