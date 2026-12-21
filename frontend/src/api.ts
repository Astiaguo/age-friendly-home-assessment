import { tr } from "./locale";
export const profiles = {
  independent: tr("行动自如"),
  cane: tr("使用拐杖"),
  walker: tr("使用助行器"),
  wheelchair: tr("使用轮椅"),
  low_vision: tr("视力下降"),
  fall_risk: tr("曾经跌倒"),
  night_waking: tr("夜间经常起床"),
};
export type Condition = keyof typeof profiles;
export type Level = "low" | "medium" | "high";
type Finding = {
  hazard: Hazard;
  id: string;
  hazard_zh: string;
  level: Level;
  suggestion: string;
  source: string;
  version: string;
};
type Item = {
  hazard: string;
  name: string;
  cost: number;
  level: Level;
  priority: "P0" | "P1" | "P2";
  sensitivity: "robust" | "budget_sensitive" | "deferred";
};
export type Report = {
  checks: import("./matrix").Checks;
  pending: Hazard[];
  source: "demo" | "review";
  trace_id: string;
  findings: Finding[];
  plan: { total: number; coverage: [number, number, number]; items: Item[] };
};
export const rooms = {
  bathroom: [
    tr("浴室"),
    tr("马桶、淋浴区和入口"),
    tr("拍下平时如厕、洗澡和进出的地方，尽量带上手边和脚下。"),
  ],
  bedroom: [
    tr("卧室"),
    tr("床边与起夜路线"),
    tr("从睡觉的位置朝门口拍，带上起身落脚处和夜间走的路。"),
  ],
  hallway: [
    tr("玄关与走廊"),
    tr("门槛与通行空间"),
    tr("顺着平时走的路线拍，带上入口内外的地面。"),
  ],
  kitchen: [
    tr("厨房"),
    tr("操作台前的通道"),
    tr("拍下平时备餐、做饭和取放东西的地方，带上脚下通道。"),
  ],
};
export type Room = keyof typeof rooms;
export const questions = {
  door_threshold: tr("入口有门槛或高差吗？"),
  floor_clutter: tr("地面有妨碍通行的杂物吗？"),
  poor_night_lighting: tr("夜间通行时照明不足吗？"),
  no_toilet_grab_bar: tr("马桶旁缺少扶手吗？"),
  no_shower_grab_bar: tr("淋浴区缺少扶手吗？"),
  no_shower_anti_slip_mat: tr("淋浴区缺少防滑垫吗？"),
};
export type Hazard = keyof typeof questions;
export type Answers = Partial<Record<Hazard, boolean | "unclear">>;
export function initial(room: Room): Answers {
  return Object.fromEntries(
    Object.keys(questions)
      .filter((k) => room === "bathroom" || !k.startsWith("no_"))
      .map((k) => [k, "unclear"]),
  );
}
export async function post<T>(
  path: string,
  body: unknown,
  signal: AbortSignal,
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
