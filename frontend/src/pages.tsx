import { tr } from "./locale";
import { profiles, type Condition, type Level, type Report } from "./api";
import { paths } from "./icons";
export function Icon({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[index]} />
    </svg>
  );
}
const mobility: Condition[] = ["independent", "cane", "walker", "wheelchair"];
export function Profile({
  value,
  onChange,
}: {
  value: Condition[];
  onChange: (v: Condition[]) => void;
}) {
  function toggle(key: Condition) {
    if (value.includes(key)) return onChange(value.filter((x) => x !== key));
    const rest = mobility.includes(key)
      ? value.filter((x) => !mobility.includes(x))
      : value;
    onChange([...rest, key]);
  }
  return (
    <>
      <div className="panel">
        {(Object.keys(profiles) as Condition[]).map((key, i) => (
          <button
            key={key}
            className={"row " + (value.includes(key) ? "chosen" : "")}
            aria-pressed={value.includes(key)}
            onClick={() => toggle(key)}
          >
            <Icon index={i + 1} />
            <span>{profiles[key]}</span>
            <i className="check" aria-hidden>
              ✓
            </i>
          </button>
        ))}
      </div>
      <p className="note">
        {tr("前四项单选，其余可多选。选择会影响改造优先级。")}
      </p>
    </>
  );
}

function Badge({ level }: { level: Level }) {
  return (
    <em className={level}>
      {{ high: tr("高"), medium: tr("中"), low: tr("低") }[level]}
      {tr("风险")}{" "}
    </em>
  );
}
export function Budget({
  value,
  change,
  plan,
}: {
  value: number;
  change: (v: number) => void;
  plan?: Report["plan"];
}) {
  return (
    <>
      <div className="panel pad">
        <output className="big">¥{value}</output>
        <input
          type="range"
          aria-label={tr("预算（元）")}
          min={0}
          max={Math.max(20000, value)}
          step={1}
          value={value}
          onChange={(e) => change(+e.target.value)}
        />
        <div className="between preset">
          {[100, 300, 400, 600].map((v) => (
            <button
              key={v}
              className={v === value ? "active" : ""}
              onClick={() => change(v)}
            >
              ¥{v}
            </button>
          ))}
        </div>
        {plan && (
          <div aria-live="polite" className="counts">
            <div className="between">
              <b>
                {tr("预计花费 ¥")}
                {plan.total}
              </b>
              <span>
                {tr("剩余 ¥")}
                {value - plan.total}
              </span>
            </div>
            <p className="blue">
              {tr("覆盖")} {plan.coverage[0]} {tr("项高风险，共")}{" "}
              {plan.coverage.reduce((a, b) => a + b)} {tr("项")}{" "}
            </p>
          </div>
        )}
      </div>
      {plan &&
        [true, false].map((include) => {
          const rows = plan.items.filter(
            (item) => (item.priority !== "P2") === include,
          );
          return rows.length ? (
            <div key={String(include)}>
              <h2>
                {include ? tr("预算内参考项目") : tr("暂未纳入")} ·{" "}
                {rows.length}
              </h2>
              <div className="panel">
                {rows.map((i) => (
                  <div className="row" key={i.hazard}>
                    <Badge level={i.level} />
                    <span>{tr(i.name)}</span>
                    <b>¥{i.cost}</b>
                  </div>
                ))}
              </div>
            </div>
          ) : null;
        })}
      <p className="note">{tr("单间参考价")}</p>
    </>
  );
}
