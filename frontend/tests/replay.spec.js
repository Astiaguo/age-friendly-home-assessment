import { test, expect } from "@playwright/test";
import { replay } from "./replay";

test("local decision replay", async ({ request }) => {
  test.skip(!process.env.AFH_REPLAY, "Set AFH_REPLAY to the local JSON file");
  const record = await replay(request, process.env.AFH_REPLAY);
  console.log(
    record.trace_id,
    "assessment, preferences, ledger, allocation and sensitivity matched",
  );
});

test("replay detects a changed allocation without recording private observations", async ({
  request,
}, info) => {
  const { writeFile } = await import("node:fs/promises");
  const { decisionRecord } = await import("../src/decision");
  const assessment = {
    home: {
      mode: "demo",
      revision: 1,
      spaces: [
        {
          room: "bedroom",
          id: "a",
          source: "sample",
          answers: { poor_night_lighting: true },
        },
      ],
    },
    resident: {
      id: "p1",
      conditions: ["independent"],
      revision: 1,
      activities: {},
    },
    budgets: { a: 300 },
  };
  const response = await request.post("/api/v2/assessment", {
    data: assessment,
  });
  if (!response.ok()) throw Error(await response.text());
  const decision = decisionRecord(assessment.home, await response.json(), {});
  const file = info.outputPath("synthetic.json");
  const save = () =>
    writeFile(
      file,
      JSON.stringify({ format: 1, assessment, draft: {}, decision }),
    );
  await save();
  await replay(request, file);
  decision.output.cases[1].reserved_cents += 1;
  await save();
  await expect(replay(request, file)).rejects.toThrow("Replay differs: output");
});
