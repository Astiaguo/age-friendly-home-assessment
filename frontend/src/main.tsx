import { english, tr, setLanguage } from "./locale";
import { Whole } from "./Whole";
import type { Draft } from "./planning";
import { Matrix } from "./matrix";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  post,
  rooms,
  type Room,
  initial,
  type Answers,
  type Hazard,
} from "./api";
import { PhotoNotes, makeFrame, type Mark } from "./PhotoNotes";
import { Capture, Review } from "./capture";
import { Budget, Icon } from "./pages";
import { Summary } from "./report";
import { ResidentEditor, ResidentContext } from "./residents";
import {
  assessment,
  commitSpace,
  newPerson,
  labelFor,
  type Person,
  type Space,
  type Snapshot,
  type HomeReport,
} from "./household";
import { targets } from "./framing";
import { mergePhoto, decide, type Candidate } from "./fusion";
import { FamilyNotes, EvidenceList } from "./notes";
import "./style.css";

const roomArt = {
  bathroom: "M2 12h20l-2 6H4zM5 12V5a3 3 0 0 1 6 0M9 6h4M6 18v2m12-2v2",
  bedroom: "M3 20V5h18v15M3 16h18M3 12h18M7 12V9h4v3M14 12V9h4v3",
  hallway: "M3 21h18M6 21V3h12v18M15 12h-1",
  kitchen: "M3 4h18v16H3zM3 9h18M7 6.5h1m3 0h1m3 0h1M7 12h10v5H7z",
};
function Rooms({ room, select }: { room: Room; select: (r: Room) => void }) {
  return (
    <div className="rooms">
      {(Object.keys(rooms) as Room[]).map((k) => (
        <button key={k} aria-pressed={room === k} onClick={() => select(k)}>
          <svg
            viewBox="0 0 24 24"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d={roomArt[k]} />
          </svg>
          <b>{rooms[k][0]}</b>
          <small>
            {k === "hallway" ? tr("通道、楼梯及阳台检查") : rooms[k][1]}
          </small>
        </button>
      ))}
    </div>
  );
}
type Stage =
  | "home"
  | "profile"
  | "room"
  | "photo"
  | "review"
  | "report"
  | "budget"
  | "whole";
function App() {
  const [mode, setMode] = useState<"normal" | "example">();
  if (mode)
    return (
      <Session example={mode === "example"} exit={() => setMode(undefined)} />
    );
  const start = (demo: boolean) => setMode(demo ? "example" : "normal");

  return (
    <main className="home">
      <nav>
        <div className="brand">
          <Icon index={0} />
          {tr("长者友好家")}{" "}
        </div>
        <select
          className="language"
          aria-label={english ? "Language" : "语言"}
          value={english ? "en" : "zh"}
          onChange={(event) => {
            setLanguage(event.currentTarget.value);
          }}
        >
          <option value="en" lang="en">
            English
          </option>
          <option value="zh" lang="zh-CN">
            简体中文
          </option>
        </select>
      </nav>
      <section>
        <img src="/living.svg" alt={tr("阳光洒进摆着蓝色沙发和绿植的客厅")} />
        <h1>
          {tr("让家更安心。")} <br />
          <span>{tr("从一个房间开始。")}</span>
        </h1>
        <p>
          {tr("拍下熟悉的角落，找出容易忽略的隐患，")} <br />
          {tr("为家人安排预算内的改造。")}{" "}
        </p>
        <button className="primary" onClick={() => start(false)}>
          {tr("开始居家评估")}{" "}
        </button>
        <button
          className="link"
          onClick={() => {
            start(true);
          }}
        >
          {tr("先看浴室示例")}{" "}
        </button>
        <small>{tr("示例使用模拟数据，无需拍照")}</small>
      </section>
    </main>
  );
}

function Session({ example, exit }: { example: boolean; exit: () => void }) {
  const [legacy, showLegacy] = useState(example);
  const [step, setStep] = useState<Stage>(example ? "report" : "profile");
  const [people, setPeople] = useState<Person[]>(() => [
    newPerson(1, example ? ["fall_risk"] : []),
  ]);
  const [who, setWho] = useState(0);
  const person = people[who];
  const [draft, setDraft] = useState(person);
  const [home, setHome] = useState<Snapshot | undefined>(() =>
    example
      ? commitSpace(undefined, {
          id: "s1",
          room: "bathroom",
          source: "sample",
          answers: Object.fromEntries(
            Object.keys(initial("bathroom")).map((k) => [k, true]),
          ),
        })
      : undefined,
  );
  const [selected, setSelected] = useState("s1");
  const space = home?.spaces.find((s) => s.id === selected);
  const [kind, setKind] = useState<Room>("bathroom");
  const [pending, setPending] = useState<Space>();
  const [target, aim] = useState<Hazard>();
  const [proposals, propose] = useState<Candidate[]>([]);
  const [note, write] = useState("");
  const incomplete = !!note.trim() || !!proposals.length;
  const [photo, save] = useState("");
  const [result, setResult] = useState<HomeReport>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [plans, setPlans] = useState<Record<string, Draft>>({});
  const active = step === "report" || step === "budget" || step === "whole";
  const report = result?.reports[selected];
  const budget = person.budgets[selected] ?? 300;
  const editing = !!home?.spaces.some((s) => s.id === pending?.id);

  useEffect(() => {
    if (!active || !home) return;
    const ctrl = new AbortController();
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const data = await post<HomeReport>(
          "v2/assessment",
          assessment(home, person, legacy),
          ctrl.signal,
        );
        if (
          data.revision !== home.revision ||
          data.resident_id !== person.resident.id ||
          data.resident_revision !== person.resident.revision ||
          home.spaces.some(
            (s) =>
              !data.reports[s.id] || legacy !== "plan" in data.reports[s.id],
          )
        )
          throw Error("Mismatched report");
        if (live) setResult(data);
      } catch {
        if (live) setError(true);
      }
    }, 180);
    const timeout = setTimeout(() => ctrl.abort(), 12000);
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(timeout);
      ctrl.abort();
    };
  }, [active, home, person, retry, legacy]);

  function invalidate() {
    setResult(undefined);
    setError(false);
  }
  function go(n: Stage) {
    if (n === "home") {
      exit();
      return;
    }
    if (n === "profile" || n === "room") {
      setPending(undefined);
      save("");
    }
    if (!["report", "budget", "whole"].includes(n)) invalidate();
    setStep(n);
    window.scrollTo(0, 0);
  }
  function editPerson(p: Person) {
    setDraft(p);
    go("profile");
  }
  function savePerson() {
    const i = people.findIndex((p) => p.resident.id === draft.resident.id);
    const next = {
      ...draft,
      label:
        draft.label.trim() || tr("长者 ") + (i < 0 ? people.length + 1 : i + 1),
      resident: { ...draft.resident, revision: draft.resident.revision + 1 },
    };
    setPeople(
      i < 0 ? [...people, next] : people.map((p, j) => (j === i ? next : p)),
    );
    setWho(i < 0 ? people.length : i);
    go(home ? "report" : "room");
  }
  function review(
    answers: Answers,
    source: Space["source"],
    cues?: Record<string, string>,
    visual?: string[],
    labels?: Record<string, string>,
    points?: Mark[],
  ) {
    const base: Space = pending ?? {
      id:
        kind +
        "-" +
        ((home?.spaces.filter((s) => s.room === kind).length ?? 0) + 1),
      room: kind,
      source,
      answers: source === "sample" ? answers : initial(kind),
    };
    const frames =
      photo && labels
        ? [
            ...(base.frames ?? []),
            makeFrame(
              photo,
              (base.photoCount ?? 0) + 1,
              labels,
              visual ?? [],
              points ?? [],
            ),
          ]
        : base.frames;
    if (source === "vision") {
      const merged = mergePhoto(base, answers, target);
      setPending({
        ...merged.next,
        frames,
        visual: [...new Set([...(base.visual ?? []), ...(visual ?? [])])],
        cues: { ...base.cues, ...cues },
      });
      propose(merged.conflicts);
    } else
      setPending({
        ...base,
        frames,
        photoCount: (base.photoCount ?? 0) + (photo ? 1 : 0),
      });
    aim(undefined);
    go("review");
  }
  function editSpace() {
    if (space) {
      setKind(space.room);
      setPending(space);
      save("");
      go("review");
    }
  }
  function commit() {
    if (!pending || incomplete) return;
    if (home && !editing) showLegacy(false);
    setHome(commitSpace(home, pending));
    setSelected(pending.id);
    setPending(undefined);
    save("");
    go("report");
  }
  function addSpace() {
    setKind(
      (Object.keys(rooms) as Room[]).find(
        (k) => !home?.spaces.some((s) => s.room === k),
      ) ?? "bathroom",
    );
    go("room");
  }
  function back() {
    if (step === "profile") {
      go(home ? "report" : "home");
    }
    if (step === "room") {
      if (home) go("report");
      else editPerson(person);
    }
    if (step === "photo") {
      if (target) {
        aim(undefined);
        save("");
        go("review");
      } else go("room");
    }
    if (step === "review") {
      if (incomplete && !window.confirm(tr("放弃还没有采纳的补充内容？")))
        return;
      write("");
      propose([]);
      save("");
      setPending(undefined);
      go(editing ? "report" : "photo");
    }
    if (step === "report") editPerson(person);
    if (step === "budget" || step === "whole") go("report");
  }
  const name = space && home ? labelFor(home, space) : rooms[kind][0];
  const sample = pending?.source === "sample";
  const mode = home?.mode;
  const hasWork = legacy
    ? !!report && "findings" in report && !!report.findings.length
    : !!result &&
      Object.values(result.reports).some((r) =>
        r.checks.some((c) => Number(c.status) > 0),
      );
  const screens: Record<Stage, [string, string, string, () => void]> = {
    home: ["", "", "", exit],
    profile: [
      home ? tr("长者档案") : tr("长者的日常情况"),
      home
        ? tr("房间记录会保留，不需要再拍照。")
        : tr("选择符合的情况，可多选"),
      home ? tr("保存并查看报告") : tr("选择房间"),
      savePerson,
    ],
    room: [
      home ? tr("添加房间") : tr("想看看哪个房间？"),
      home
        ? tr("已有房间会保留，也能添加第二个同类空间。")
        : tr("可以逐个添加，本次评估中随时切换。"),
      tr("查看拍摄指引"),
      () => go("photo"),
    ],
    photo: [
      target
        ? tr("补拍") + targets[target]?.[0]
        : english
          ? `${rooms[kind][0]} photos`
          : tr("拍摄") + rooms[kind][0],
      mode === "demo"
        ? tr("示例住宅只使用模拟观察。")
        : tr("请在光线充足时拍摄"),
      "",
      () => {},
    ],
    review: [
      editing ? tr("修改") + name : tr("核对房间情况"),
      sample
        ? tr("AI 分析演示 · 模拟观察")
        : editing
          ? tr("修改将同步给本次所有长者")
          : pending?.source === "vision"
            ? tr("AI 初步观察 · 请确认")
            : tr("手动核对"),
      tr("分析并生成报告"),
      commit,
    ],
    report: [
      english ? `${name} report` : name + tr("评估报告"),
      mode === "demo"
        ? tr("模拟示例 · 非实拍识别")
        : space?.source === "vision"
          ? tr("AI 辅助 · 经用户核对")
          : tr("住宅自查 · 用户填写"),
      report && !hasWork ? tr("补充或修改回答") : tr("下一步"),
      () => {
        if (!hasWork) return editSpace();
        if (legacy && english) {
          invalidate();
          showLegacy(false);
          go("whole");
          return;
        }
        go(legacy ? "budget" : "whole");
      },
    ],
    whole: [
      tr("全屋改造预算"),
      person.label + tr(" · 报价与 ±30% 试算"),
      tr("返回报告"),
      () => go("report"),
    ],
    budget: [
      tr("浴室示例预算"),
      tr("模拟方案"),
      tr("重新选择长者情况"),
      () => editPerson(person),
    ],
  };
  const [title, sub, action, next] = screens[step];
  const stageIndex = [
    "profile",
    "room",
    "photo",
    "review",
    "report",
    "budget",
  ].indexOf(step === "whole" ? "budget" : step);
  return (
    <>
      <main>
        <nav>
          <button onClick={back}>{tr("上一步")}</button>
          <b>{tr("长者友好家")}</b>
          <button
            onClick={() => {
              if (
                !home ||
                window.confirm(tr("结束本次评估？所有房间和长者档案都会清空。"))
              )
                exit();
            }}
          >
            {home ? tr("结束评估") : tr("首页")}
          </button>
        </nav>
        <div className="track">
          {Array.from({ length: 6 }, (_, i) => (
            <i key={i} className={i <= stageIndex ? "on" : ""} />
          ))}
        </div>
        <section
          key={step}
          className={step === "report" ? "report" : undefined}
        >
          <header>
            <div>
              <h1>{title}</h1>
              <small>{sub}</small>
            </div>
          </header>
          {step === "profile" && (
            <ResidentEditor person={draft} update={setDraft} />
          )}
          {step === "room" && <Rooms room={kind} select={setKind} />}
          {step === "photo" && (
            <Capture
              room={kind}
              photo={photo}
              save={save}
              mode={mode}
              target={target}
              manual={() => {
                save("");
                review(initial(kind), "manual");
              }}
              review={(a, ai, cues, visual, labels, points) =>
                review(
                  a,
                  ai ? "vision" : "manual",
                  cues,
                  visual,
                  labels,
                  points,
                )
              }
              sample={(a) => {
                save("");
                review(a, "sample");
              }}
            />
          )}
          {step === "review" && pending && (
            <>
              {pending.frames?.length ? (
                <PhotoNotes
                  key={pending.frames.length}
                  space={pending}
                  save={(s, k, conflict) => {
                    setPending(s);
                    const origin = english ? "Photo pin" : "照片标注";
                    const rest = proposals.filter(
                      (p) =>
                        p.feature !== k ||
                        !(
                          p.origin.startsWith(tr("照片 ")) ||
                          p.origin === origin
                        ),
                    );
                    if (
                      conflict &&
                      !rest.some((p) => p.feature === conflict && p.value)
                    )
                      rest.push({ feature: conflict, value: true, origin });
                    propose(rest);
                  }}
                />
              ) : (
                photo && (
                  <img
                    className="review"
                    src={photo}
                    alt={tr("当前核对的房间照片")}
                  />
                )
              )}
              <FamilyNotes
                space={pending}
                update={setPending}
                proposals={proposals}
                setProposals={propose}
                dirty={note}
                setDirty={write}
              />
              <EvidenceList space={pending} update={setPending} />
              {!sample &&
                !incomplete &&
                Object.entries(pending.answers).some(
                  ([k, v]) => targets[k as Hazard] && v === "unclear",
                ) && (
                  <div className="extra-shot">
                    <b>{tr("还有没拍清的地方？")}</b>
                    <div className="chips">
                      {(Object.keys(pending.answers) as Hazard[])
                        .filter(
                          (k) => targets[k] && pending.answers[k] === "unclear",
                        )
                        .map((k) => (
                          <button
                            key={k}
                            onClick={() => {
                              aim(k);
                              save("");
                              go("photo");
                            }}
                          >
                            {tr("补拍")}
                            {targets[k]?.[0]}
                          </button>
                        ))}
                    </div>
                    <small>
                      {tr("补拍只更新所选区域，也可以直接在下方回答。")}
                    </small>
                  </div>
                )}
              <Review
                cues={pending.cues}
                origins={pending.origins}
                photo={photo}
                simulated={sample}
                answers={pending.answers}
                set={(answers, k) =>
                  setPending(
                    decide(pending, k, answers[k] ?? "unclear", tr("手动核对")),
                  )
                }
                ai={pending.source === "vision" && !editing}
              />
            </>
          )}
          {step === "report" && home && space && (
            <>
              <div className="house panel">
                <div className="between">
                  <b>
                    {tr("我的住宅 ·")} {home.spaces.length}{" "}
                    {english && home.spaces.length === 1
                      ? "room"
                      : tr("个房间")}
                  </b>
                  {home.spaces.length < 24 && (
                    <button className="blue" onClick={addSpace}>
                      {tr("＋ 添加房间")}{" "}
                    </button>
                  )}
                </div>
                <div className="chips">
                  {home.spaces.map((s) => (
                    <button
                      key={s.id}
                      aria-pressed={s.id === selected}
                      onClick={() => setSelected(s.id)}
                    >
                      {labelFor(home, s)}
                    </button>
                  ))}
                </div>
                <div className="between">
                  <b>{tr("为谁评估")}</b>
                  <button
                    className="blue"
                    onClick={() => editPerson(newPerson(people.length + 1))}
                  >
                    {tr("＋ 添加长者")}{" "}
                  </button>
                </div>
                <div className="chips">
                  {people.map((p, i) => (
                    <button
                      key={p.resident.id}
                      aria-pressed={i === who}
                      onClick={() => {
                        if (i !== who) {
                          invalidate();
                          setWho(i);
                        }
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                  <button className="blue" onClick={() => editPerson(person)}>
                    {tr("编辑档案")}{" "}
                  </button>
                </div>
                <ResidentContext person={person} room={space.room} />
              </div>
              {legacy && (
                <button
                  className="link"
                  onClick={() => {
                    invalidate();
                    showLegacy(false);
                  }}
                >
                  {tr("按家人情况评估")}{" "}
                </button>
              )}

              {report &&
                ("plan" in report ? (
                  <Summary
                    report={report}
                    room={space.room}
                    conditions={person.resident.conditions}
                    edit={editSpace}
                  />
                ) : (
                  <Matrix
                    key={selected + person.resident.id}
                    report={report}
                    resident={person.resident}
                    space={space}
                    edit={editSpace}
                    save={(resident) => {
                      invalidate();
                      setPeople(
                        people.map((p, i) =>
                          i === who ? { ...p, resident } : p,
                        ),
                      );
                    }}
                  />
                ))}
            </>
          )}
          {step === "whole" && home && result && (
            <Whole
              person={person}
              home={home}
              result={result}
              d={
                plans[person.resident.id] ?? {
                  currency: english ? "USD" : "CNY",
                }
              }
              set={(d) => setPlans({ ...plans, [person.resident.id]: d })}
            />
          )}
          {step === "budget" && legacy && (
            <button
              className="link"
              onClick={() => {
                invalidate();
                showLegacy(false);
                go("whole");
              }}
            >
              {tr("按家人情况算全屋预算")}{" "}
            </button>
          )}
          {step === "budget" && legacy && (
            <>
              <Budget
                value={budget}
                plan={report && "plan" in report ? report.plan : undefined}
                change={(v) => {
                  if (v === budget) return;
                  invalidate();
                  setPeople(
                    people.map((p, i) =>
                      i === who
                        ? { ...p, budgets: { ...p.budgets, [selected]: v } }
                        : p,
                    ),
                  );
                }}
              />
            </>
          )}
          {active &&
            !report &&
            (error ? (
              <div role="alert" className="panel pad">
                {tr("评估服务暂时无法连接。")}{" "}
                <button
                  className="blue"
                  onClick={() => {
                    setError(false);
                    setRetry((x) => x + 1);
                  }}
                >
                  {tr("重新尝试")}{" "}
                </button>
              </div>
            ) : (
              <p role="status" className="working">
                {tr("正在整理各房间的建议…")}{" "}
              </p>
            ))}
        </section>
      </main>
      {action && (
        <footer>
          <div>
            <button
              className="primary"
              disabled={
                (step === "review" && incomplete) ||
                (step === "profile" && !draft.resident.conditions.length) ||
                (step === "report" && !report)
              }
              onClick={next}
            >
              {step === "review" && incomplete
                ? tr("请先处理上方的补充内容")
                : action}
            </button>
          </div>
        </footer>
      )}
    </>
  );
}
document.documentElement.lang = english ? "en" : "zh-CN";
document.title = tr("长者友好家");
createRoot(document.getElementById("root")!).render(<App />);
