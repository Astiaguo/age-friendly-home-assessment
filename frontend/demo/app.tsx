import { Difficulties, matches, type Difficulty } from "../src/Difficulties";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { english, tr, setLanguage } from "../src/locale";
import { Profile, Icon } from "../src/pages";
import { profiles, type Condition } from "../src/api";
import { Whole } from "../src/Whole";
import { newPerson } from "../src/household";
import { tasks, order, type Draft } from "../src/planning";
import { decisionRecord } from "../src/decision";
import { plain } from "../src/language";
import { assess, defaults, L, options, prices, rooms } from "./model";
import "../src/style.css";
import "./demo.css";
import { photos } from "./photos";
document.documentElement.lang = english ? "en" : "zh-CN";
document.title = tr("长者友好家");
const titles = [
  L("A safer home.", "让家更安心。"),
  tr("长者的日常情况"),
  L("Choose rooms", "选择房间"),
  L("Photo findings", "照片里的隐患"),
  L("Add details", "补充使用情况"),
  tr("评估报告"),
  tr("全屋改造预算"),
];
const next = [
  L("Explore this home", "体验示例住宅"),
  L("Choose rooms", "选择房间"),
  L("View photos", "查看照片"),
  L("Review details", "核对使用情况"),
  tr("分析并生成报告"),
  L("Plan your budget", "规划全屋预算"),
  tr("返回报告"),
];
function App() {
  const [needs, setNeeds] = useState<Difficulty[]>([]);
  const difficultyPanel = (
    <Difficulties
      value={needs}
      change={(v) => {
        setNeeds(v);
        update();
      }}
    />
  );
  const [pin, point] = useState(0);
  const [step, go] = useState(0),
    [ids, select] = useState(rooms.map((r) => r.id)),
    [tab, focus] = useState(0);
  const [conditions, profile] = useState<Condition[]>(["cane"]),
    [answers, edit] = useState(defaults),
    [revision, bump] = useState(1);
  const [draft, set] = useState<Draft>({
    currency: english ? "USD" : "CNY",
    limit: english ? "160" : "800",
    examples: {
      CNY: prices,
      USD: {
        "bathroom-W02": "120",
        "bathroom-W03": "25",
        "bathroom-W04": "120",
        "bathroom-W05": "95",
        "bathroom-W07": "40",
        "bedroom-T01": "35",
        "bedroom-T10": "40",
        "bedroom-R01": "65",
        "bedroom-R02": "20",
        "living-T01": "25",
        "living-T02": "0",
        "living-R06": "85",
        "hallway-T01": "5",
        "hallway-T02": "0",
        "hallway-T10": "40",
        "hallway-T05": "55",
        "hallway-T06": "95",
        "kitchen-K01": "0",
        "kitchen-K02": "50",
        "kitchen-K04": "30",
      },
    },
  });
  const active = rooms.filter((r) => ids.includes(r.id)),
    photo = active[tab] ?? active[0];
  const { home, result } = assess(active, conditions, answers, revision, needs);
  const jobs = tasks(home, result, draft).sort(order);
  function move(n: number) {
    go(n);
    window.scrollTo(0, 0);
  }
  function update() {
    bump((v) => v + 1);
    set((d) => ({ ...d, answer: undefined }));
  }
  function toggle(r: (typeof rooms)[number]) {
    select(ids.includes(r.id) ? ids.filter((i) => i !== r.id) : [...ids, r.id]);
    point(0);
    focus(0);
    update();
  }
  const mobility = conditions.find((c) =>
    ["independent", "wheelchair", "walker", "cane"].includes(c),
  );
  const disabled = (step === 1 && !mobility) || (step === 2 && !ids.length);
  const compare = (
    <details className="panel compare">
      <summary>
        {conditions.map((c) => profiles[c]).join(" · ")} · {L("Change", "更改")}
      </summary>
      <Profile
        value={conditions}
        onChange={(v) => {
          if (
            v.some((c) =>
              ["cane", "walker", "wheelchair", "independent"].includes(c),
            )
          ) {
            profile(v);
            update();
          }
        }}
      />
      {difficultyPanel}
      <small>
        {L(
          "Room details and quotes stay the same when you switch residents.",
          "沿用房间回答和报价。日常情况不同，可返回修改回答。",
        )}
      </small>
    </details>
  );
  function exportPlan() {
    const data = {
      format: "sample-home-v1",
      difficulties: needs,
      conditions,
      photoReview: Object.fromEntries(active.map((r) => [r.id, photos[r.id]])),
      rooms: ids,
      answers: Object.fromEntries(
        active.flatMap((r) =>
          r.checks.map(([k]) => [r.id + "-" + k, answers[r.id + "-" + k]]),
        ),
      ),
      decision: decisionRecord(home, result, draft),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "sample-plan.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const tabs = (
    <div className="tabs">
      {active.map((r, i) => (
        <button
          key={r.id}
          aria-pressed={i === tab}
          onClick={() => {
            focus(i);
            point(0);
          }}
        >
          {r.name}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <main className={step ? "demo" : "home demo"}>
        <nav>
          {step ? (
            <>
              <button onClick={() => move(step - 1)}>{tr("上一步")}</button>
              <b>{tr("长者友好家")}</b>
              <button
                onClick={() => {
                  if (confirm(tr("结束本次评估？所有房间和长者档案都会清空。")))
                    location.reload();
                }}
              >
                {L("Reset", "重置")}
              </button>
            </>
          ) : (
            <>
              <div className="brand">
                <Icon index={0} />
                {tr("长者友好家")}
              </div>
              <select
                className="language"
                aria-label={L("Language", "语言")}
                value={english ? "en" : "zh"}
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="en">English</option>
                <option value="zh">简体中文</option>
              </select>
            </>
          )}
        </nav>
        {step === 0 ? (
          <section>
            <img src={rooms[2].image} alt={rooms[2].name} />
            <h1>
              {titles[0]}
              <br />
              <span>{L("Five rooms to explore.", "从五个房间开始。")}</span>
            </h1>
            <p>
              {L(
                "Use sample photos to see which changes fit your family and your budget.",
                "看看家人需要哪些改造，再选出预算内能做的项目。",
              )}
            </p>
            <button className="primary" onClick={() => move(5)}>
              {L("See the assessment", "直接看评估报告")}
            </button>
            <button className="link" onClick={() => move(1)}>
              {L("Choose a resident and rooms", "选择长者和房间")}
            </button>
            <small>
              {L(
                "5 photos · Editable sample answers",
                "5 张实景照片 · 示例回答可修改",
              )}
            </small>
          </section>
        ) : (
          <>
            <div className="track">
              {titles.slice(1).map((t, i) => (
                <i key={t} className={i < step ? "on" : ""} />
              ))}
            </div>
            <h1>{titles[step]}</h1>
            {step === 1 && (
              <Profile
                value={conditions}
                onChange={(v) => {
                  profile(v);
                  update();
                }}
              />
            )}
            {step === 1 && difficultyPanel}
            {step === 2 && (
              <>
                <p>{L("Select one or more rooms.", "选择一间或多间。")}</p>
                <div className="tiles">
                  {rooms.map((r) => (
                    <button
                      key={r.id}
                      aria-pressed={ids.includes(r.id)}
                      onClick={() => toggle(r)}
                    >
                      <img src={r.image} alt="" />
                      <span>{r.name}</span>
                      <i aria-hidden="true">{ids.includes(r.id) ? "✓" : ""}</i>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 3 && (
              <>
                {tabs}
                <div className="annotated">
                  <img className="preview" src={photo.image} alt={photo.name} />
                  {photos[photo.id].map((spot, i) => (
                    <button
                      key={i}
                      aria-pressed={pin === i}
                      aria-label={spot.title}
                      style={{ left: spot.x + "%", top: spot.y + "%" }}
                      onClick={() => {
                        point(i);
                        document
                          .querySelector(".annotated")
                          ?.scrollIntoView({ block: "start" });
                      }}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <div className="panel selectedSpot" aria-live="polite">
                  <b>
                    {pin + 1} · {photos[photo.id][pin].title}
                  </b>
                  <p>{photos[photo.id][pin].note}</p>
                </div>
                <div className="panel spots">
                  {photos[photo.id].map((spot, i) => (
                    <button
                      key={i}
                      aria-pressed={pin === i}
                      onClick={() => {
                        point(i);
                        document
                          .querySelector(".annotated")
                          ?.scrollIntoView({ block: "start" });
                      }}
                    >
                      <span>{i + 1}</span>
                      <div>
                        <b>{spot.title}</b>
                      </div>
                    </button>
                  ))}
                </div>
                <small>
                  {L(
                    "Photo notes prepared in advance. Tap a number to explore.",
                    "已提前标注照片。点数字看详情。",
                  )}
                </small>
              </>
            )}
            {step === 4 && (
              <>
                <p>
                  {L(
                    "Review the sample answers and change any that don’t fit.",
                    "已填好示例回答。只改和家里不同的地方。",
                  )}
                </p>
                {tabs}
                <div className="panel">
                  {photo.checks.map(([k]) => {
                    const id = photo.id + "-" + k;
                    return (
                      <label className="question" key={id}>
                        {plain[k][0]}
                        <select
                          value={answers[id]}
                          onChange={(e) => {
                            edit({ ...answers, [id]: e.target.value });
                            update();
                          }}
                        >
                          {options(k).map((o) => (
                            <option key={o} value={o}>
                              {tr(o)}
                            </option>
                          ))}
                        </select>
                        <small>{tr(answers[id])}</small>
                      </label>
                    );
                  })}
                </div>
                <button
                  className="blue"
                  onClick={() => {
                    edit(defaults);
                    update();
                  }}
                >
                  {L("Restore all sample answers", "恢复全部示例回答")}
                </button>
              </>
            )}
            {step === 5 && (
              <>
                {compare}
                {tabs}
                <button
                  className="photoLink"
                  onClick={() => {
                    point(0);
                    move(3);
                  }}
                >
                  <img src={photo.image} alt="" />
                  <span>
                    {L("View annotated photo", "查看照片标注")} ·{" "}
                    {photos[photo.id].length} ›
                  </span>
                </button>
                <small>
                  {L(
                    "Based on sample answers for this resident.",
                    "以下建议结合了这位长者的示例回答。",
                  )}
                </small>
                {jobs
                  .filter((j) => j.rooms?.includes(photo.id))
                  .map((j) => {
                    const k = j.id.slice(photo.id.length + 1),
                      spot = photos[photo.id].find((s) => s.rule === k);
                    return (
                      <article key={j.id} className="panel finding">
                        <div>
                          <small>
                            {["", tr("一般"), tr("优先"), tr("紧急")][j.level]}
                            {j.need === 2
                              ? tr(" · 日常必需")
                              : j.need
                                ? tr(" · 与长者情况相关")
                                : ""}
                          </small>
                          <b>{j.name.slice(photo.name.length + 3)}</b>
                          {matches(needs, k).map((t) => (
                            <p key={t}>{t}</p>
                          ))}
                          {spot && <p>{spot.title}</p>}
                          <details>
                            <summary>{L("Why?", "查看依据")}</summary>
                            {tr(answers[j.id])}
                            <button className="blue" onClick={() => move(4)}>
                              {tr("修改我的回答")}
                            </button>
                          </details>
                        </div>
                      </article>
                    );
                  })}
                {!jobs.some((j) => j.rooms?.includes(photo.id)) && (
                  <h2>{tr("暂时没有改造建议")}</h2>
                )}
                <div className="extras">
                  {photos[photo.id]
                    .filter(
                      (s) =>
                        !s.rule ||
                        !jobs.some((j) => j.id === photo.id + "-" + s.rule),
                    )
                    .map((s) => (
                      <details key={s.title}>
                        <summary>{s.title}</summary>
                        <p>{s.note}</p>
                      </details>
                    ))}
                </div>
                <button className="blue" onClick={() => move(4)}>
                  {L("Edit room details", "修改房间情况")}
                </button>
              </>
            )}
            {step === 6 && (
              <>
                <p>
                  {L(
                    "You can edit the sample prices below.",
                    "以下是示例价，可按实际报价修改。",
                  )}
                </p>
                {compare}
                <Whole
                  standalone
                  home={home}
                  result={result}
                  person={newPerson(1, conditions)}
                  d={draft}
                  set={set}
                />
                <button className="blue" onClick={exportPlan}>
                  {L("Save decision record (.json)", "导出决策记录 (.json)")}
                </button>
              </>
            )}
          </>
        )}
      </main>
      {step > 0 && (
        <footer>
          <div>
            <button
              className="primary"
              disabled={disabled}
              onClick={() => move(step === 6 ? 5 : step + 1)}
            >
              {next[step]}
            </button>
          </div>
        </footer>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
