import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { assessment, newPerson } from "../src/household";
import { decisionRecord } from "../src/decision";
import { mergePhoto, decide } from "../src/fusion";

test("private photo evidence survives profile switches and pricing", async ({
  request,
}) => {
  test.skip(!process.env.AFH_VISUAL_LOG, "Needs private photo outputs");
  test.setTimeout(120000);
  const records = (await readFile(process.env.AFH_VISUAL_LOG, "utf8"))
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  const post = async (path, data) => {
    const response = await request.post("/api/v2/" + path, { data });
    expect(response.ok()).toBeTruthy();
    return response.json();
  };
  for (const { room, id, result } of records) {
    expect(result.status).toBe("review");
    let s = mergePhoto({ room, id, answers: {} }, result.answers).next;
    s.visual = result.visual;
    const text =
      room === "bathroom"
        ? "马桶旁边的玻璃隔断上装了一个专用承重扶手，地砖本身是防滑砖"
        : "夜间照明不足";
    const note = await post("family-note", { room, text });
    expect(note.skipped).toBe(0);
    for (const c of note.candidates)
      s = decide(s, c.feature, c.value, "家属文字");
    const home = { revision: 1, mode: "live", spaces: [s] };
    for (const [i, mode] of [
      "independent",
      "cane",
      "walker",
      "wheelchair",
    ].entries()) {
      const p = newPerson(i + 1, [mode]);
      p.resident.transfer = ["independent", "support", "support", "assisted"][
        i
      ];
      const report = await post("assessment", assessment(home, p));
      const checks = report.reports[id].checks;
      for (const [key, value] of Object.entries(result.cues))
        expect(checks.find((c) => c.rule === key).visual).toEqual(value);
      if (room === "bathroom") {
        const support = checks.find((c) => c.rule === "W02");
        expect(support.fact).toBe("马桶旁有扶手");
        expect(support.status).toBe("Q");
        expect(checks.find((c) => c.rule === "W03").fact).toContain("防滑砖");
      }
      for (const limit of ["0", "600", "1000", "1900", "5000"]) {
        const d = decisionRecord(home, report, { limit });
        const actual = await post("allocation", d.input);
        expect(actual).toEqual(d.output);
        expect(actual.cases[1].total_cents).toBeLessThanOrEqual(
          Number(limit) * 100,
        );
        if (room !== "bathroom" && Number(limit) >= 200)
          expect(actual.cases[1].ids).toContain(id + "-T10");
      }
    }
  }
  console.log(records.length, "photo records x 4 profiles x 5 budgets");
});
