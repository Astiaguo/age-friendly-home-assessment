import { tr } from "./locale";
import { plain } from "./language";
import { useState } from "react";
import type { Space, Resident } from "./household";
import type { Report } from "./api";
type Check = {
  id: string;
  rule: string;
  title: string;
  version: string;
  options: string[];
  status: number | string;
  reason: string;
  fact: string;
  visual?: string;
  observed: Record<string, string>;
  field?: keyof NonNullable<Space["origins"]>;
  source: string;
  basis: string;
  focus: string;
  when: string;
  action: string;
  need: number;
  hints: string[];
  direct?: string[];
};
export type Checks = Check[];
const conditional: Record<string, string> = {
  W02: tr("起身要借力，可装扶手"),
  W04: tr("进出淋浴间要借力，可装扶手"),
  W03: tr("湿地会滑，可做防滑处理"),
  T05: tr("绊脚或卡轮，可改平门槛"),
  T10: tr("起夜看不清，可装夜灯"),
};
const labels = ["", tr("有空再做"), tr("优先"), tr("紧急")];
export function Matrix({
  space,
  resident,
  report,
  save,
  edit,
}: {
  space: Space;
  resident: Resident;
  report: Pick<Report, "checks">;
  save: (r: Resident) => void;
  edit: () => void;
}) {
  const rows = report.checks;
  const actions = rows.filter((r) => Number(r.status) > 0);
  const [changes, change] = useState(resident.activities?.[space.id] ?? {});
  const [events, mark] = useState(resident.incidents?.[space.id] ?? []);
  const [open, setOpen] = useState(false);
  const groups = [...new Set(rows.map((r) => r.rule[0]))];
  function origin(r: Check) {
    return (
      (r.field && space.origins?.[r.field]) ??
      (space.source === "sample" ? tr("示例") : tr("住宅核对"))
    );
  }
  const hasFact = (r: Check) => Object.keys(r.observed).length > 0;
  const observations = rows.filter(
    (r) => hasFact(r) && !(Number(r.status) > 0),
  );
  const observedLight = rows.some((r) => r.rule === "T10" && hasFact(r));
  const cue = (r: Check) => r.visual ?? space.cues?.[r.rule];
  const prompts = rows
    .filter(
      (r) =>
        !hasFact(r) &&
        !(observedLight && r.rule === "R02") &&
        (r.status === "U" || r.status === "Q") &&
        !resident.activities?.[space.id]?.[r.id],
    )
    .filter(
      (r) =>
        cue(r) ||
        ((!r.fact || ["W02", "W04", "W03"].includes(r.rule)) && r.hints.length),
    )
    .sort(
      (a, b) =>
        Number(!!b.direct?.length) - Number(!!a.direct?.length) ||
        Number(!!cue(b) && !!b.hints.length) -
          Number(!!cue(a) && !!a.hints.length) ||
        Number(!!cue(b)) - Number(!!cue(a)) ||
        Number(!!b.fact) - Number(!!a.fact),
    )
    .slice(0, 1);
  function answer(r: Check, value: string) {
    if (!value) return;
    const next = { ...changes, [r.id]: value };
    change(next);
    save({
      ...resident,
      revision: resident.revision + 1,
      activities: { ...resident.activities, [space.id]: next },
      incidents: { ...resident.incidents, [space.id]: events },
    });
    window.scrollTo(0, 0);
  }
  return (
    <div className="assessment">
      {actions.map((r) => (
        <article
          key={r.id}
          data-rule={r.rule}
          className={"panel lead " + (r.status === 3 ? "urgent" : "")}
        >
          <div className="eyeline">
            {labels[Number(r.status)]} ·{" "}
            {r.rule === "W02"
              ? tr("马桶旁")
              : r.rule === "W04"
                ? tr("淋浴间")
                : tr(r.title)}
          </div>
          <h2>{plain[r.rule]?.[1] ?? r.action}</h2>
          {r.direct?.map((h) => (
            <small className="reported" key={h}>
              {tr(h)}
            </small>
          ))}
          {hasFact(r) && <small className="reported">{tr(r.fact)}</small>}
        </article>
      ))}
      {observations.map((r) => {
        const resolved = r.status === "NA" || r.status === 0;
        return (
          <div className="panel observation" key={r.id} data-rule={r.rule}>
            <b className="reported">{tr(r.fact)}</b>
            {resolved ? (
              <small>
                {r.status === "NA"
                  ? tr("这位长者不涉及此项")
                  : tr("日常使用没困难")}
              </small>
            ) : (
              <>
                <p>
                  {r.rule === "T10" &&
                  space.answers.poor_night_lighting === false
                    ? tr("夜间照明充足")
                    : (conditional[r.rule] ?? plain[r.rule]?.[0])}
                </p>
                <select
                  aria-label={tr("使用情况 · ") + tr(r.title)}
                  value={changes[r.id] ?? ""}
                  onChange={(e) => answer(r, e.target.value)}
                >
                  <option value="">{tr("补充使用情况")}</option>
                  {r.options.map((o) => (
                    <option key={o} value={o}>
                      {tr(o)}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        );
      })}
      {!actions.length && !observations.length && (
        <div className="panel lead">
          <h2>{tr("暂时没有改造建议")}</h2>
        </div>
      )}
      {prompts.length > 0 && (
        <div className="prereq">
          <h2>{tr("再问一句")}</h2>
          {prompts.map((r) => (
            <div key={r.id} className="matrix-row">
              {cue(r) && (
                <small>
                  {tr("照片里可能有")}
                  {tr(cue(r)!)}
                </small>
              )}
              <b>{plain[r.rule]?.[0] ?? tr(r.title)}</b>
              <select
                aria-label={tr("快速回答 · ") + tr(r.title)}
                value=""
                onChange={(e) => answer(r, e.target.value)}
              >
                <option value="">{tr("请选择")}</option>
                {r.options.map((o) => (
                  <option key={o} value={o}>
                    {tr(o)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
      <button className="primary" onClick={() => setOpen(!open)}>
        {open ? tr("收起使用情况") : tr("补充长者使用情况")}
      </button>
      {open && (
        <div className="matrix-form">
          <p className="note">{tr("按平时的情况选，不用现场试。")}</p>
          {groups.map((g) => (
            <details className="panel" key={g}>
              <summary>
                {
                  {
                    T: tr("出入与通行"),
                    R: tr("卧室与起居"),
                    W: tr("如厕与洗浴"),
                    S: tr("楼梯与登高"),
                    K: tr("厨房"),
                    Y: tr("阳台"),
                  }[g]
                }
              </summary>
              {rows
                .filter((r) => r.rule[0] === g)
                .map((r) => (
                  <div key={r.id} className="matrix-row">
                    <b>{tr(r.title)}</b>
                    {r.visual && (
                      <small>
                        {tr("照片线索 ·")} {tr(r.visual)}
                      </small>
                    )}
                    <small>{plain[r.rule]?.[0]}</small>
                    {r.fact && (
                      <small>
                        {origin(r)} · {tr(r.fact)}
                      </small>
                    )}
                    <select
                      aria-label={tr(r.title)}
                      value={changes[r.id] ?? ""}
                      onChange={(e) => {
                        const next = { ...changes };
                        if (e.target.value) next[r.id] = e.target.value;
                        else delete next[r.id];
                        change(next);
                        mark(events.filter((id) => id !== r.id));
                      }}
                    >
                      <option value="">{tr("沿用住宅观察")}</option>
                      {r.options.map((o) => (
                        <option key={o} value={o}>
                          {tr(o)}
                        </option>
                      ))}
                    </select>
                    {changes[r.id] && <p>{tr(changes[r.id])}</p>}
                    {r.options.slice(0, -3).includes(changes[r.id]) && (
                      <label>
                        <input
                          type="checkbox"
                          checked={events.includes(r.id)}
                          onChange={(e) =>
                            mark(
                              e.target.checked
                                ? [...events, r.id]
                                : events.filter((id) => id !== r.id),
                            )
                          }
                        />
                        {tr(
                          "曾因此跌倒或差点跌倒，问题还在，下次也没有安全的替代办法",
                        )}{" "}
                      </label>
                    )}
                  </div>
                ))}
            </details>
          ))}
          <button
            className="link"
            onClick={() => {
              save({
                ...resident,
                revision: resident.revision + 1,
                activities: { ...resident.activities, [space.id]: changes },
                incidents: { ...resident.incidents, [space.id]: events },
              });
              window.scrollTo(0, 0);
            }}
          >
            {tr("保存使用情况并重新评估")}{" "}
          </button>
        </div>
      )}
      <button className="link" onClick={edit}>
        {tr("修改我的回答")}{" "}
      </button>
    </div>
  );
}
