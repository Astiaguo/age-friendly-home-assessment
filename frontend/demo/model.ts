import { matches, type Difficulty } from "../src/Difficulties";
import matrix from "../../backend/rules/matrix.json";
import policy from "./private/policy.json";

import bathroom from "./assets/bathroom.jpg";
import bedroom from "./assets/bedroom.jpg";
import hallway from "./assets/hallway.jpg";
import living from "./assets/living.jpg";
import kitchenA from "./assets/kitchen.jpg";

import { english, tr } from "../src/locale";
import type { Room, Condition } from "../src/api";
import type { Snapshot, HomeReport } from "../src/household";
import type { Checks } from "../src/matrix";
export const L = (en: string, zh: string) => (english ? en : zh);
export type Rule = keyof typeof matrix.rules;
type Case = {
  id: string;
  name: string;
  image: string;
  room: Room;
  checks: [Rule, number, boolean][];
};
// A scenario is an editable family response and example quote, never a vision verdict.
// Living spaces share the existing TR activity family, with a separate room identity.
export const rooms: Case[] = [
  {
    id: "bathroom",
    name: tr("浴室"),
    room: "bathroom",
    image: bathroom,
    checks: [
      ["W02", 600, true],
      ["W03", 120, false],
      ["W04", 600, false],
      ["W05", 500, false],
      ["W07", 180, true],
    ],
  },
  {
    id: "bedroom",
    name: tr("卧室"),
    room: "bedroom",
    image: bedroom,
    checks: [
      ["T01", 180, true],
      ["T10", 200, true],
      ["R01", 300, false],
      ["R02", 90, false],
    ],
  },
  {
    id: "living",
    name: L("Living room", "客厅"),
    room: "bedroom",
    image: living,
    checks: [
      ["T01", 100, false],
      ["T02", 0, true],
      ["R06", 450, false],
    ],
  },
  {
    id: "hallway",
    name: L("Hallway", "走廊"),
    room: "hallway",
    image: hallway,
    checks: [
      ["T01", 20, true],
      ["T02", 0, false],
      ["T10", 200, false],
      ["T05", 280, false],
      ["T06", 500, false],
    ],
  },
  {
    id: "kitchen",
    name: tr("厨房"),
    room: "kitchen",
    image: kitchenA,
    checks: [
      ["K01", 0, true],
      ["K02", 260, false],
      ["K04", 160, false],
    ],
  },
];
export const defaults: Record<string, string> = {},
  prices: Record<string, string> = {};
export function options(k: Rule) {
  return [
    ...Object.keys(matrix.rules[k].options),
    "符合日常使用需求",
    "还不清楚",
    "不涉及此活动",
  ];
}
for (const r of rooms)
  for (const [k, price, active] of r.checks) {
    defaults[r.id + "-" + k] = active ? options(k)[0] : "还不清楚";
    prices[r.id + "-" + k] = String(price);
  }
export function assess(
  selected: Case[],
  conditions: Condition[],
  answers: Record<string, string>,
  revision: number,
  difficulties: Difficulty[] = [],
) {
  const home: Snapshot = {
    mode: "demo",
    revision,
    spaces: selected.map((r) => ({
      id: r.id,
      displayName: r.name,
      room: r.room,
      source: "sample",
      answers: {},
    })),
  };
  const reports: HomeReport["reports"] = {};
  for (const r of selected) {
    const checks: Checks = r.checks.map(([k]) => {
      const rule = matrix.rules[k],
        modifier = policy.rules[k];
      const reason = answers[r.id + "-" + k];
      const levels: Record<string, number | string> = {
        ...rule.options,
        符合日常使用需求: 0,
        还不清楚: "U",
        不涉及此活动: "NA",
      };
      const status = levels[reason];
      const direct = matches(difficulties, k);
      const need =
        Number(status) > 0
          ? Math.max(
              direct.length ? 2 : modifier.base,
              Number(
                modifier.boost.some((t) => conditions.some((c) => c === t)),
              ),
            )
          : 0;
      return {
        ...rule,
        id: k,
        rule: k,
        version: matrix.version,
        reason,
        status,
        need,
        options: options(k),
        observed: {},
        hints: direct,
        direct,
        fact: "",
      };
    });
    reports[r.id] = { trace_id: r.id, checks };
  }
  const result: HomeReport = {
    revision,
    resident_revision: revision,
    resident_id: "p1",
    reports,
  };
  return { home, result };
}
