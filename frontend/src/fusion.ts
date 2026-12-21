import { questions, type Hazard, type Answers } from "./api";
import type { Space } from "./household";

export const facts = {
  door_threshold: ["入口有高差", "入口没有高差"],
  floor_clutter: ["通道有杂物", "通道没有杂物"],
  poor_night_lighting: ["夜间照明不足", "夜间照明充足"],
  no_toilet_grab_bar: ["马桶旁没有扶手", "马桶旁有扶手"],
  no_shower_grab_bar: ["淋浴区没有扶手", "淋浴区有扶手"],
  no_shower_anti_slip_mat: ["淋浴区没有防滑垫", "淋浴区有防滑垫"],
  anti_slip_tile: ["使用防滑砖", "未使用防滑砖"],
  slippery: ["使用时会打滑", "使用时不易打滑"],
  missing_night_light: ["没有夜灯", "有夜灯"],
  standing_water: ["有积水", "没有积水"],
};
export type Feature = keyof typeof facts;
export type Detail = Exclude<Feature, Hazard>;
export type Evidence = { feature: Feature; value: boolean; origin: string };
export type Candidate = Evidence & { phrase?: string };
export function describe(k: Feature, value: boolean) {
  return facts[k][value ? 0 : 1];
}
export function reading(space: Space, key: Feature) {
  return key in questions
    ? space.answers[key as Hazard]
    : space.details?.[key as Detail];
}
export function decide(
  space: Space,
  key: Feature,
  value: boolean | "unclear",
  origin: string,
): Space {
  const next = { ...space, origins: { ...space.origins, [key]: origin } };
  if (key in questions)
    return { ...next, answers: { ...next.answers, [key]: value } };
  const details = { ...space.details };
  if (value === "unclear") delete details[key as Detail];
  else details[key as Detail] = value;
  return { ...next, details };
}

// A supplemental photo never clears previous observations. Disagreements
// require an explicit choice, even when the previous source was a model.
export function mergePhoto(space: Space, incoming: Answers, target?: Hazard) {
  const n = (space.photoCount ?? 0) + 1;
  let next: Space = { ...space, source: "vision", photoCount: n };
  const conflicts: Candidate[] = [];
  for (const key of Object.keys(incoming) as Hazard[]) {
    const v = incoming[key];
    if (
      typeof v !== "boolean" ||
      key === "poor_night_lighting" ||
      (target && key !== target)
    )
      continue;
    const origin = "照片 " + n;
    const old = reading(space, key);
    if (typeof old === "boolean" && old !== v)
      conflicts.push({ feature: key, value: v, origin });
    else if (typeof old !== "boolean") next = decide(next, key, v, origin);
  }
  return { next, conflicts };
}
