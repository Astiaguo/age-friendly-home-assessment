import { useState } from "react";
import { labelFor } from "./household";
import { useAllocation } from "./useAllocation";
import { canShare, order, priceBreak, type Draft } from "./planning";
import { decideBudget, downloadDecision } from "./decision";
import type { HomeReport, Snapshot, Person } from "./household";
export function Whole({
  home,
  person,
  result,
  d,
  set,
}: {
  home: Snapshot;
  person: Person;
  result: HomeReport;
  d: Draft;
  set: (d: Draft) => void;
}) {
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
          text: labelFor(home, s) + " · " + r.fact,
        })),
    );

  const { listed, gap } = local;
  const remote = useAllocation(jobs, cap, local);
  const cases = local.cases;
  const current = cases[1];

  const urgent = jobs.filter((j) => j.level === 3 && !current.ids.has(j.id));
  const shown = jobs.filter((j) => !room || j.rooms?.includes(room));
  const count = jobs.filter((j) => j.price === undefined).length;
  const chosen = shown.filter((j) => current.ids.has(j.id)).sort(order);
  const later = shown.filter(
    (j) => j.ready && j.price !== undefined && !current.ids.has(j.id),
  );
  const pending = shown.filter((j) => !j.ready || j.price === undefined);
  function line(j: (typeof jobs)[number]) {
    return (
      <div className="allocation-line" key={j.id}>
        <span>
          {j.name}
          <small>
            {["", "一般", "优先", "紧急"][j.level]}
            {j.first
              ? " · 同级优先"
              : j.need === 2
                ? " · 日常必需"
                : j.need === 1
                  ? " · 与长者情况相关"
                  : ""}
          </small>
        </span>
        <b>
          {j.price === undefined
            ? "未报价"
            : (d.prices?.[j.id] ? "" : "参考 ") + "¥" + j.price}
        </b>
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
        {amount("全屋预算（元）", limit, "不限", (v) =>
          set({ ...d, limit: v }),
        )}
        {limit !== "" && (
          <input
            type="range"
            aria-label="调整全屋预算"
            min={0}
            max={Math.max(
              20000,
              Math.ceil((listed * 1.3) / 500) * 500,
              Number(limit),
            )}
            step={1}
            value={limit}
            onChange={(e) => set({ ...d, limit: e.target.value })}
          />
        )}
        <h2 aria-live="polite">全屋预计花费 ¥{cases[1].total}</h2>
        {urgent.length > 0 && (
          <div className="urgent-reserve" role="status">
            <b>优先处理 · {urgent.map((j) => j.name).join("、")}</b>
            {current.urgentGap > 0 && (
              <span>已计价的紧急项目还差 ¥{current.urgentGap}</span>
            )}
            {current.pendingUrgent.length > 0 && (
              <span>请先补充紧急项目报价或确认计入</span>
            )}
          </div>
        )}
        {cap !== undefined && (
          <strong className="balance">
            {current.hold ? "已预留" : "剩余"} ¥{cap - current.total}
          </strong>
        )}
        <p>
          全屋 {jobs.length} 项 · 合计 ¥{listed}
          {gap ? " · 还差 ¥" + gap : ""}
          {count ? " · " + count + " 项未报价" : ""}
        </p>
      </section>
      {!room && q && (
        <section className="panel pad preference">
          {q.pick === undefined ? (
            <>
              <h3>平时哪件事更费劲？</h3>
              <p>预算不够全做，选一项优先安排。</p>
              {q.options.map((j) => (
                <button
                  key={j.id}
                  onClick={() =>
                    set({ ...d, answer: { key: q.key, pick: j.id } })
                  }
                >
                  {j.activity}
                  <small>
                    {j.name} · ¥{j.price}
                  </small>
                </button>
              ))}
              <button
                className="link"
                onClick={() =>
                  set({ ...d, answer: { key: q.key, pick: null } })
                }
              >
                说不清，按原方案
              </button>
            </>
          ) : (
            <>
              <span>
                {q.chosen ? "优先安排 · " + q.chosen.name : "已沿用原方案"}
              </span>
              <button
                className="link"
                onClick={() => set({ ...d, answer: undefined })}
              >
                重新选择
              </button>
            </>
          )}
        </section>
      )}
      <details className="panel explain">
        <summary>为什么先做这些？</summary>
        {new URLSearchParams(location.search).get("replay") === "1" && (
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
            导出本次决策记录
          </button>
        )}
        <p>
          同级先看你标记的项目，再看日常必需的支撑和坐具、长者的使用情况，最后比较价格。
        </p>
        <p>想换一项，在报价里点「同级优先」。</p>
      </details>
      {home.spaces.length > 1 && (
        <div className="filters" role="group" aria-label="按房间查看全屋分配">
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
                : "全屋"}
            </button>
          ))}
        </div>
      )}
      {room && (
        <p className="filter-note">
          只看
          {labelFor(
            home,
            home.spaces.find((s) => s.id === room)!,
          )}{" "}
          · 全屋预算不变
        </p>
      )}
      {remote.offline && <small>已在手机上计算</small>}
      <div className="panel pad selected-jobs" aria-live="polite">
        <h3>这次做 · {chosen.length} 项</h3>
        {chosen.map(line)}
        {!chosen.length && (
          <p>
            {current.hold
              ? "先为紧急项目留出预算。"
              : later.length
                ? "当前预算不够。"
                : pending.length
                  ? "请先填写报价或勾选参考价。"
                  : "本房间暂无项目。"}
          </p>
        )}
      </div>
      {later.length > 0 && (
        <div className="panel pad deferred-jobs">
          <h3>
            {current.hold ? "暂缓安排" : "超出预算"} · {later.length} 项
          </h3>
          {later.map(line)}
        </div>
      )}
      {pending.length > 0 && (
        <details className="panel pad">
          <summary>未计入 · {pending.length} 项</summary>
          {pending.map(line)}
        </details>
      )}
      {unresolved.length > 0 && (
        <details className="panel explain">
          <summary>还没算进预算的情况 · {unresolved.length} 项</summary>
          {unresolved.map((item) => (
            <p key={item.key}>{item.text}</p>
          ))}
          <small>回到报告，选好使用情况后再算。</small>
        </details>
      )}
      <details className="panel quotes">
        <summary>填写或修改报价</summary>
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
                  })
                }
              />
              {labelFor(home, s)} · 便位和淋浴区共用呼叫器
            </label>
          ))}
        {raw
          .filter((j) => !room || j.rooms?.includes(room))
          .map((j) => (
            <section className="quote-item" key={j.id}>
              <div className="quote-head">
                <small>{["", "一般", "优先", "紧急"][j.level]}</small>
                <h3>{j.name}</h3>
              </div>
              {amount(
                "报价（元）",
                d.prices?.[j.id] ?? "",
                j.reference ? "参考 " + j.reference : "未报价",
                (v) => set({ ...d, prices: { ...d.prices, [j.id]: v } }),
              )}
              <div className="quote-actions">
                <button
                  className="prefer"
                  aria-pressed={!!j.first}
                  onClick={() =>
                    set({
                      ...d,
                      answer: undefined,
                      first: { ...d.first, [j.id]: !j.first },
                    })
                  }
                >
                  同级优先
                </button>
                <label>
                  计入试算
                  <input
                    type="checkbox"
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
            <summary>报价 ±30% 试算</summary>
            {cap !== undefined && (
              <>
                {local.stable.size > 0 && (
                  <p>
                    始终能做 ·{" "}
                    {jobs
                      .filter((j) => local.stable.has(j.id))
                      .map((j) => j.name)
                      .join("、")}
                  </p>
                )}
                {!local.changes.length && (
                  <p>报价一起涨跌 30% 以内，清单不变。</p>
                )}
                {local.changes.map(({ direction, percent, removed, added }) => {
                  const rounded = Number(percent.toFixed(2));
                  const amount =
                    (rounded !== percent ? "约" : "") + rounded + "%";
                  return (
                    <p key={direction}>
                      {direction === "up"
                        ? percent === 0
                          ? "一涨价"
                          : "整体涨幅超过" + amount
                        : "整体降幅达到" + amount}
                      {removed.length > 0 &&
                        "，暂缓" + removed.map((j) => j.name).join("、")}
                      {added.length > 0 &&
                        "，可加做" + added.map((j) => j.name).join("、")}
                    </p>
                  );
                })}
              </>
            )}
            {[cases[0], cases[2]].map((c) => {
              const lost = jobs.filter(
                (j) => cases[1].ids.has(j.id) && !c.ids.has(j.id),
              );
              const extra = jobs.filter(
                (j) => !cases[1].ids.has(j.id) && c.ids.has(j.id),
              );
              return (
                <p key={c.percent}>
                  {c.percent === 70 ? "降" : "涨"}价 30% · ¥{c.total}
                  <br />
                  {lost.length
                    ? "少做 " + lost.map((j) => j.name).join("、") + " "
                    : ""}
                  {extra.length
                    ? "多做 " + extra.map((j) => j.name).join("、")
                    : ""}
                  {!lost.length && !extra.length ? "项目不变" : ""}
                </p>
              );
            })}
          </details>
        ) : null)}
      {!room && limit && jobs.some((j) => j.ready && j.price !== undefined) && (
        <details className="panel pad">
          <summary>单项报价变多少会影响清单？</summary>
          {jobs.map((j) => {
            const change = priceBreak(jobs, j.id, Number(limit));
            if (!change) return null;
            return (
              <div key={j.id}>
                <h3>
                  {j.name} · ¥{j.price}
                </h3>
                <p>
                  {change.chosen ? "涨到" : "降到"} ¥{change.price}
                  {change.removed.length
                    ? "，预算不够做" +
                      change.removed.map((x) => x.name).join("、")
                    : ""}
                  {change.added.length
                    ? "，可做" + change.added.map((x) => x.name).join("、")
                    : ""}
                  。
                </p>
              </div>
            );
          })}
        </details>
      )}
    </div>
  );
}
