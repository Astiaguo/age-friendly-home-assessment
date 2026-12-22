import { tr, itemUnit, english } from "./locale";
import { useState } from "react";
import { labelFor } from "./household";
import { useAllocation } from "./useAllocation";
import {
  switchCurrency,
  samplePrice,
  canShare,
  order,
  type Draft,
} from "./planning";
import { decideBudget, downloadDecision } from "./decision";
import type { HomeReport, Snapshot, Person } from "./household";
export function Whole({
  home,
  person,
  result,
  d,
  set,
  standalone = false,
}: {
  standalone?: boolean;
  home: Snapshot;
  person: Person;
  result: HomeReport;
  d: Draft;
  set: (d: Draft) => void;
}) {
  const unit = d.currency ?? "CNY",
    sign = unit === "USD" ? "$" : "¥";
  const money = (text: string) =>
    tr(text)
      .replace("¥", sign)
      .replace("CNY", unit)
      .replace("（元）", unit === "USD" ? "（美元）" : "（元）");
  const [room, filterRoom] = useState("");
  const {
    raw,
    limit,
    cap,
    jobs,
    question: q,
    local,
  } = decideBudget(home, result, d);
  const unresolved = home.spaces
    .filter((s) => !room || room === s.id)
    .flatMap((s) =>
      result.reports[s.id].checks
        .filter(
          (r) =>
            Object.keys(r.observed).length &&
            (r.status === "Q" || r.status === "U"),
        )
        .map((r) => ({
          key: s.id + "-" + r.id,
          text: labelFor(home, s) + " · " + tr(r.fact),
        })),
    );

  const { listed, gap } = local;
  const remote = useAllocation(jobs, cap, local, !standalone);
  const cases = local.cases;
  const current = cases[1];

  const urgent = jobs.filter(
    (j) => (j.level === 3 || j.locked) && !current.ids.has(j.id),
  );
  const shown = jobs.filter((j) => !room || j.rooms?.includes(room));
  const count = jobs.filter((j) => j.price === undefined).length;
  const chosen = shown.filter((j) => current.ids.has(j.id)).sort(order);
  const later = shown.filter(
    (j) => j.ready && j.price !== undefined && !current.ids.has(j.id),
  );
  const pending = shown.filter((j) => !j.ready || j.price === undefined);
  function toggleShared(
    locks: Draft["locked"] = {},
    room: string,
    shared: boolean,
  ) {
    const a = room + "-W08",
      b = a + "b",
      both = a + "-shared";
    const keep = !!(locks[a] || locks[b] || locks[both]);
    return {
      ...locks,
      [a]: !shared && keep,
      [b]: !shared && keep,
      [both]: shared && keep,
    };
  }
  function priority(j: (typeof jobs)[number]) {
    if (j.level === 3)
      return (
        <small>
          {english ? "Automatically protected" : "紧急项目自动保障"}
        </small>
      );
    return (
      <button
        type="button"
        className="prefer"
        aria-pressed={!!j.locked}
        onClick={() =>
          set({
            ...d,
            answer: undefined,
            locked: { ...d.locked, [j.id]: !j.locked },
          })
        }
      >
        {english ? "Protect funding" : "优先保障"}
      </button>
    );
  }
  function line(j: (typeof jobs)[number]) {
    return (
      <div className="allocation-line" key={j.id}>
        <span>
          {j.name}
          <small>
            {["", tr("一般"), tr("优先"), tr("紧急")][j.level]}
            {j.first
              ? tr(" · 同级优先")
              : j.need === 2
                ? tr(" · 日常必需")
                : j.need === 1
                  ? tr(" · 与长者情况相关")
                  : ""}
          </small>
        </span>
        <div className="job-price">
          <b>
            {j.price === undefined
              ? tr("未报价")
              : (d.prices?.[j.id] || d.examples ? "" : tr("参考 ")) +
                sign +
                j.price}
          </b>
          {priority(j)}
        </div>
      </div>
    );
  }
  function amount(
    label: string,
    value: string,
    placeholder: string,
    change: (v: string) => void,
  ) {
    return (
      <label className="amount">
        {label}
        <input
          aria-label={label}
          inputMode="numeric"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            if (/^\d{0,8}$/.test(e.target.value)) change(e.target.value);
          }}
        />
      </label>
    );
  }
  return (
    <div className="assessment whole">
      <section className="panel pad">
        <label className="currency">
          {english ? "Currency" : "币种"}
          <select
            value={unit}
            onChange={(e) =>
              set(switchCurrency(d, e.target.value === "USD" ? "USD" : "CNY"))
            }
          >
            <option value="USD">
              {english ? "USD · US dollar" : "USD · 美元"}
            </option>
            <option value="CNY">
              {english ? "CNY · Chinese yuan" : "CNY · 人民币"}
            </option>
          </select>
        </label>
        <small>
          {english
            ? "Each currency has its own budget and quotes."
            : "两种币种分别记录预算和报价，不自动换算。"}
        </small>
        {amount(money("全屋预算（元）"), limit, tr("不限"), (v) =>
          set({ ...d, limit: v }),
        )}
        {limit !== "" && (
          <input
            type="range"
            aria-label={tr("调整全屋预算")}
            min={0}
            max={Math.min(
              99_999_999,
              Math.max(
                20000,
                Math.ceil((listed * 1.3) / 500) * 500,
                Number(limit),
              ),
            )}
            step={1}
            value={limit}
            onChange={(e) => set({ ...d, limit: e.target.value })}
          />
        )}
        <h2 aria-live="polite">
          {money("全屋预计花费 ¥")}
          {cases[1].total}
        </h2>
        {urgent.length > 0 && (
          <div className="urgent-reserve" role="status">
            <b>
              {tr("优先处理 ·")} {urgent.map((j) => j.name).join(tr("、"))}
            </b>
            {current.requiredGap > 0 && (
              <span>
                {english ? "Funding gap " : "已报价的保障项目还差 "}
                {sign}
                {current.requiredGap}
              </span>
            )}
            {current.pendingUrgent.length + current.pendingLocks.length > 0 && (
              <span>
                {english
                  ? "Add missing quotes or include pending items."
                  : "请补充报价或确认计入。"}
              </span>
            )}
          </div>
        )}
        {cap !== undefined && (
          <strong className="balance">
            {current.hold ? tr("已预留") : tr("剩余")} {sign}
            {cap - current.total}
          </strong>
        )}
        <p>
          {english
            ? `${jobs.length} ${itemUnit(jobs.length)} · ${count ? "Subtotal" : "Total"} ${sign}`
            : `全屋 ${jobs.length} 项 · 合计 ${sign}`}
          {listed}
          {gap ? money(" · 还差 ¥") + gap : ""}
          {count ? " · " + count + tr(" 项未报价") : ""}
        </p>
      </section>
      {!room && q && (
        <section className="panel pad preference">
          {q.pick === undefined ? (
            <>
              <h3>{tr("平时哪件事更费劲？")}</h3>
              <p>{tr("预算不够全做，选一项优先安排。")}</p>
              {q.options.map((j) => (
                <button
                  key={j.id}
                  onClick={() =>
                    set({ ...d, answer: { key: q.key, pick: j.id } })
                  }
                >
                  {j.activity}
                  <small>
                    {j.name} · {sign}
                    {j.price}
                  </small>
                </button>
              ))}
              <button
                className="link"
                onClick={() =>
                  set({ ...d, answer: { key: q.key, pick: null } })
                }
              >
                {tr("说不清，按原方案")}{" "}
              </button>
            </>
          ) : (
            <>
              <span>
                {q.chosen
                  ? tr("优先安排 · ") + q.chosen.name
                  : tr("已沿用原方案")}
              </span>
              <button
                className="link"
                onClick={() => set({ ...d, answer: undefined })}
              >
                {tr("重新选择")}{" "}
              </button>
            </>
          )}
        </section>
      )}
      <details className="panel explain">
        <summary>{tr("为什么先做这些？")}</summary>
        {!standalone &&
          new URLSearchParams(location.search).get("replay") === "1" && (
            <button
              className="link"
              onClick={() =>
                downloadDecision(
                  home,
                  person,
                  result,
                  d,
                  remote.verified
                    ? "verified"
                    : remote.mismatch
                      ? "mismatch"
                      : remote.offline
                        ? "offline"
                        : "local",
                )
              }
            >
              {tr("导出本次决策记录")}{" "}
            </button>
          )}
        <p>
          {english
            ? "Urgent work comes first, then items you protect. Remaining funds go to other work by risk, daily needs and cost."
            : "先保紧急项目，再保你选的项目。余款按风险、日常需要和报价分配。"}
        </p>
        <p>
          {english
            ? "Tap Protect funding again to return to automatic planning."
            : "再点一次「优先保障」就能取消。"}
        </p>
      </details>
      {home.spaces.length > 1 && (
        <div
          className="filters"
          role="group"
          aria-label={tr("按房间查看全屋分配")}
        >
          {[...new Set(["", ...home.spaces.map((s) => s.id)])].map((id) => (
            <button
              key={id}
              aria-pressed={room === id}
              onClick={() => filterRoom(id)}
            >
              {id
                ? labelFor(
                    home,
                    home.spaces.find((s) => s.id === id)!,
                  )
                : tr("全屋")}
            </button>
          ))}
        </div>
      )}
      {room && (
        <p className="filter-note">
          {tr("只看")}{" "}
          {labelFor(
            home,
            home.spaces.find((s) => s.id === room)!,
          )}{" "}
          {tr("· 全屋预算不变")}{" "}
        </p>
      )}
      {remote.offline && <small>{tr("已在手机上计算")}</small>}
      <div className="panel pad selected-jobs" aria-live="polite">
        <h3>
          {tr("这次做 ·")} {chosen.length} {itemUnit(chosen.length)}
        </h3>
        {chosen.map(line)}
        {!chosen.length && (
          <p>
            {current.hold
              ? english
                ? "Funds reserved for protected items."
                : "已为保障项目预留预算。"
              : later.length
                ? tr("当前预算不够。")
                : pending.length
                  ? tr("请先填写报价或勾选参考价。")
                  : tr("本房间暂无项目。")}
          </p>
        )}
      </div>
      {later.length > 0 && (
        <div className="panel pad deferred-jobs">
          <h3>
            {current.hold ? tr("暂缓安排") : tr("超出预算")} · {later.length}{" "}
            {itemUnit(later.length)}{" "}
          </h3>
          {later.map(line)}
        </div>
      )}
      {pending.length > 0 && (
        <details className="panel pad">
          <summary>
            {tr("未计入 ·")} {pending.length} {itemUnit(pending.length)}
          </summary>
          {pending.map(line)}
        </details>
      )}
      {unresolved.length > 0 && (
        <details className="panel explain">
          <summary>
            {tr("还没算进预算的情况 ·")} {unresolved.length}{" "}
            {itemUnit(unresolved.length)}
          </summary>
          {unresolved.map((item) => (
            <p key={item.key}>{item.text}</p>
          ))}
          <small>{tr("回到报告，选好使用情况后再算。")}</small>
        </details>
      )}
      <details className="panel quotes">
        <summary>{tr("填写或修改报价")}</summary>
        {home.spaces
          .filter((s) => (!room || room === s.id) && canShare(result, s.id))
          .map((s) => (
            <label className="panel pad" key={s.id}>
              <input
                type="checkbox"
                checked={!!d.shared?.[s.id]}
                onChange={(e) =>
                  set({
                    ...d,
                    shared: { ...d.shared, [s.id]: e.target.checked },
                    locked: toggleShared(d.locked, s.id, e.target.checked),
                    answer: undefined,
                  })
                }
              />
              {labelFor(home, s)} {tr("· 便位和淋浴区共用呼叫器")}{" "}
            </label>
          ))}
        {raw
          .filter((j) => !room || j.rooms?.includes(room))
          .map((j) => (
            <section className="quote-item" key={j.id}>
              <div className="quote-head">
                <small>
                  {["", tr("一般"), tr("优先"), tr("紧急")][j.level]}
                </small>
                <h3>{j.name}</h3>
              </div>
              {amount(
                money("报价（元）"),
                d.prices?.[j.id] ?? samplePrice(d, j.id) ?? "",
                j.reference ? tr("参考 ") + j.reference : tr("未报价"),
                (v) => set({ ...d, prices: { ...d.prices, [j.id]: v } }),
              )}
              <small className="origin">
                {d.prices?.[j.id]
                  ? english
                    ? "Your quote"
                    : "家属报价"
                  : j.price === undefined
                    ? tr("未报价")
                    : d.examples
                      ? english
                        ? "Sample price"
                        : "示例价"
                      : english
                        ? "Reference price"
                        : "参考价"}
                {d.examples && d.prices?.[j.id] !== undefined && (
                  <button
                    className="blue"
                    onClick={() => {
                      const prices = { ...d.prices },
                        ready = { ...d.ready };
                      delete prices[j.id];
                      delete ready[j.id];
                      set({ ...d, prices, ready, answer: undefined });
                    }}
                  >
                    {english ? "Restore sample" : "恢复示例价"}
                  </button>
                )}
              </small>
              <div className="quote-actions">
                {priority(j)}
                <label>
                  {tr("计入试算")}{" "}
                  <input
                    type="checkbox"
                    disabled={!!j.locked}
                    checked={j.ready}
                    onChange={(e) =>
                      set({
                        ...d,
                        ready: { ...d.ready, [j.id]: e.target.checked },
                      })
                    }
                  />
                </label>
              </div>
            </section>
          ))}
      </details>
      {!room &&
        (jobs.some((j) => j.ready && j.price !== undefined) ? (
          <details className="panel pad">
            <summary>{tr("报价 ±30% 试算")}</summary>
            <p>
              {cap === undefined
                ? english
                  ? "No budget limit."
                  : "预算不限。"
                : english
                  ? `Budget stays at ${sign}${cap}. Only prices change.`
                  : `预算仍是 ${sign}${cap}，只调整报价。`}
            </p>
            {[cases[0], cases[2]].map((c) => {
              const lost = jobs.filter(
                (j) => cases[1].ids.has(j.id) && !c.ids.has(j.id),
              );
              const extra = jobs.filter(
                (j) => !cases[1].ids.has(j.id) && c.ids.has(j.id),
              );
              return (
                <p key={c.percent}>
                  <b>
                    {english
                      ? c.percent === 70
                        ? "Prices fall by 30%"
                        : "Prices rise by 30%"
                      : c.percent === 70
                        ? "降价 30%"
                        : "涨价 30%"}{" "}
                    · {sign}
                    {c.total}
                  </b>
                  <br />
                  {lost.length > 0 && (
                    <>
                      {english ? "No longer covered · " : "暂缓 "}
                      {lost.map((j) => j.name).join(tr("、"))}
                      <br />
                    </>
                  )}
                  {extra.length > 0 && (
                    <>
                      {english ? "Now covered · " : "可以加做 "}
                      {extra.map((j) => j.name).join(tr("、"))}
                    </>
                  )}
                  {!lost.length && !extra.length && tr("项目不变")}
                </p>
              );
            })}
          </details>
        ) : null)}
    </div>
  );
}
