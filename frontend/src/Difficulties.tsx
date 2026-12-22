import { english } from "./locale";
import { difficulties } from "../../backend/rules/matrix.json";
export type Difficulty = keyof typeof difficulties;
export function matches(keys: Difficulty[], rule: string) {
  return keys
    .filter((k) => difficulties[k].rules.includes(rule))
    .map((k) => (english ? difficulties[k].en : difficulties[k].zh));
}
export function Difficulties({
  value = [],
  change,
}: {
  value?: Difficulty[];
  change: (v: Difficulty[]) => void;
}) {
  return (
    <section className="panel pad needs">
      <h3>{english ? "What feels difficult?" : "哪些动作比较吃力？"}</h3>
      <small>
        {english ? "Optional · Select all that apply." : "选填，可多选"}
      </small>
      {(Object.keys(difficulties) as Difficulty[]).map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={value.includes(k)}
            onChange={(e) =>
              change(
                e.target.checked ? [...value, k] : value.filter((x) => x !== k),
              )
            }
          />
          {english ? difficulties[k].en : difficulties[k].zh}
        </label>
      ))}
    </section>
  );
}
