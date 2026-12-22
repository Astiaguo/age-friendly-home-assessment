import { useState } from "react";
import { english, tr } from "./locale";
import { decide } from "./fusion";
import type { Space } from "./household";
import type { Hazard } from "./api";

export type Mark = {
  code: string;
  x?: number;
  y?: number;
  source: "model" | "family";
};
export type Frame = {
  src: string;
  labels: Record<string, string>;
  marks: Mark[];
  number: number;
};
export function makeFrame(
  src: string,
  number: number,
  labels: Frame["labels"],
  seen: string[],
  points: Mark[],
): Frame {
  const marks: Mark[] = points
    .filter(
      (p) =>
        seen.includes(p.code) &&
        [p.x, p.y].every(
          (v) => v != null && Number.isInteger(v) && v >= 0 && v <= 1000,
        ),
    )
    .map((p) => ({ ...p, source: "model" }));
  for (const code of seen)
    if (!marks.some((m) => m.code === code))
      marks.push({ code, source: "model" });
  return { src, number, labels, marks };
}
const hazards: Partial<Record<string, Hazard>> = {
  path_objects: "floor_clutter",
  raised_edge: "door_threshold",
};
const l = (a: string, b: string) => (english ? a : b);
export function PhotoNotes({
  space,
  save,
}: {
  space: Space;
  save: (s: Space, removed?: Hazard, conflict?: Hazard) => void;
}) {
  const frames = space.frames!;
  const [which, choose] = useState(frames.length - 1);
  const frame = frames[which] ?? frames.at(-1)!;
  const [moving, move] = useState<number>();
  const [active, select] = useState(0);
  const [extra, setExtra] = useState("");
  function update(marks: Mark[]) {
    const all = frames.map((f) => (f === frame ? { ...f, marks } : f));
    const visual = [...new Set(all.flatMap((f) => f.marks.map((m) => m.code)))];
    let next: Space = { ...space, frames: all, visual, cues: {} };
    let removed: Hazard | undefined;
    let conflict: Hazard | undefined;
    for (const [code, key] of Object.entries(hazards)) {
      if (!key) continue;
      const origin = space.origins?.[key];
      const own =
        origin === tr("照片 ") + frame.number ||
        origin === l("Photo pin", "照片标注") + frame.number ||
        origin === l("Updated photo", "已修改标注");
      if (
        frame.marks.some((m) => m.code === code) &&
        !marks.some((m) => m.code === code)
      ) {
        if (!visual.includes(code)) removed = key;
        if (own)
          next = decide(
            next,
            key,
            visual.includes(code) ? true : "unclear",
            l("Updated photo", "已修改标注"),
          );
      }
      if (
        !frame.marks.some((m) => m.code === code) &&
        marks.some((m) => m.code === code)
      ) {
        if (next.answers[key] === false) conflict = key;
        else if (next.answers[key] !== true)
          next = decide(
            next,
            key,
            true,
            l("Photo pin", "照片标注") + frame.number,
          );
      }
    }
    save(next, removed, conflict);
  }
  const m = frame.marks[active];
  return (
    <section className="pin-editor">
      {frames.length > 1 && (
        <div className="chips">
          {frames.map((f, i) => (
            <button
              key={i}
              aria-pressed={which === i}
              onClick={() => {
                choose(i);
                setExtra("");
                move(undefined);
                select(0);
              }}
            >
              {l("Photo ", "照片 ")}
              {f.number}
            </button>
          ))}
        </div>
      )}
      <div className="pin-image">
        <img
          className="review"
          alt={tr("当前核对的房间照片")}
          src={frame.src}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const coords = {
              x: Math.round((1000 * (e.clientX - r.left)) / r.width),
              y: Math.round((1000 * (e.clientY - r.top)) / r.height),
            };
            if (moving !== undefined) {
              update(
                frame.marks.map((a, i) =>
                  i === moving ? { ...a, ...coords, source: "family" } : a,
                ),
              );
              move(undefined);
            } else if (extra) {
              select(frame.marks.length);
              update([
                ...frame.marks,
                { ...coords, code: extra, source: "family" },
              ]);
              setExtra("");
            }
          }}
        />
        {frame.marks.map(
          (a, i) =>
            a.x != null &&
            a.y != null && (
              <button
                key={i}
                style={{
                  left: "clamp(17px," + a.x / 10 + "%,100% - 17px)",
                  top: "clamp(17px," + a.y / 10 + "%,100% - 17px)",
                }}
                aria-pressed={i === active}
                onClick={() => {
                  select(i);
                  move(undefined);
                  setExtra("");
                }}
              >
                {i + 1}
              </button>
            ),
        )}
      </div>
      <div className="panel pad">
        <b>{l("Photo notes", "照片标注")}</b>
        <p aria-live="polite">
          {moving !== undefined || extra
            ? l("Tap the new position on the photo.", "点一下照片中的位置。")
            : l(
                "Check each marker or add a missing object.",
                "点编号核对位置，也可以补标。",
              )}
        </p>
        {frame.marks.map((a, i) => (
          <button
            className="pin-row"
            key={i}
            aria-pressed={active === i}
            onClick={() => {
              select(i);
              move(undefined);
              setExtra("");
            }}
          >
            {i + 1} · {tr(frame.labels[a.code] ?? a.code)}{" "}
            <small>
              {a.x == null
                ? l("Locate", "待定位")
                : a.source === "model"
                  ? "AI"
                  : l("Edited", "已编辑")}
            </small>
          </button>
        ))}
        {m && (
          <>
            <select
              aria-label={l("Edit marker", "修改标注")}
              value={m.code}
              onChange={(e) => {
                move(undefined);
                update(
                  frame.marks.map((a, i) =>
                    i === active
                      ? { ...a, code: e.target.value, source: "family" }
                      : a,
                  ),
                );
              }}
            >
              {Object.entries(frame.labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {tr(v)}
                </option>
              ))}
            </select>
            <div className="between">
              <button
                className="blue"
                onClick={() => {
                  setExtra("");
                  move(moving == null ? active : undefined);
                }}
              >
                {moving != null
                  ? l("Cancel", "取消")
                  : l("Move marker", "调整位置")}
              </button>
              <button
                className="blue"
                onClick={() => {
                  update(frame.marks.filter((_, i) => i !== active));
                  select(0);
                  move(undefined);
                }}
              >
                {l("Remove marker", "删除标注")}
              </button>
            </div>
          </>
        )}
        <select
          aria-label={l("Add marker", "补充标注")}
          value={extra}
          onChange={(e) => {
            move(undefined);
            setExtra(e.target.value);
          }}
        >
          <option value="">{l("+ Add a marker", "＋ 补充标注")}</option>
          {Object.entries(frame.labels).map(([k, v]) => (
            <option key={k} value={k}>
              {tr(v)}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
