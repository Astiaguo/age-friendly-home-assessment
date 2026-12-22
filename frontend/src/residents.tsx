import { Difficulties } from "./Difficulties";
import { tr } from "./locale";
import { Profile } from "./pages";
import { profiles, type Room } from "./api";
import type { Person, Resident } from "./household";

export function ResidentEditor({
  person,
  update,
}: {
  person: Person;
  update: (p: Person) => void;
}) {
  const { resident: r } = person;
  function set(part: Partial<Resident>) {
    update({ ...person, resident: { ...r, ...part } });
  }
  return (
    <>
      <label className="person-field panel">
        {tr("称呼")}{" "}
        <input
          maxLength={14}
          value={person.label}
          placeholder={tr("例如，家人 A")}
          onChange={(e) => update({ ...person, label: e.target.value })}
        />
      </label>
      <Profile
        value={r.conditions}
        onChange={(conditions) => set({ conditions })}
      />
      <Difficulties
        value={r.difficulties}
        change={(difficulties) => set({ difficulties })}
      />
      <h2>
        {tr("日常起居")} <small>{tr("选填")}</small>
      </h2>
      <div className="panel">
        <label className="person-field">
          {tr("起坐与移位")}{" "}
          <select
            value={r.transfer}
            onChange={(e) =>
              set({ transfer: e.target.value as Resident["transfer"] })
            }
          >
            <option value="unknown">{tr("暂不填写")}</option>
            <option value="independent">{tr("独立完成")}</option>
            <option value="support">{tr("需要借力")}</option>
            <option value="assisted">{tr("需要他人协助")}</option>
          </select>
        </label>
        <label className="person-field">
          {tr("站立与转身")}{" "}
          <select
            value={r.balance}
            onChange={(e) =>
              set({ balance: e.target.value as Resident["balance"] })
            }
          >
            <option value="unknown">{tr("暂不填写")}</option>
            <option value="steady">{tr("通常平稳")}</option>
            <option value="unsteady">{tr("偶尔不稳")}</option>
          </select>
        </label>
        <label className="person-field">
          {tr("照护情况")}{" "}
          <select
            value={r.care}
            onChange={(e) => set({ care: e.target.value as Resident["care"] })}
          >
            <option value="unknown">{tr("暂不填写")}</option>
            <option value="alone">{tr("独居")}</option>
            <option value="family">{tr("与家人同住")}</option>
            <option value="helper">{tr("有照护人员")}</option>
          </select>
        </label>
      </div>
      <p className="note">
        {tr("称呼只在本机显示。退出评估或刷新页面后，记录会清空。")}{" "}
      </p>
    </>
  );
}

export function ResidentContext({
  person,
  room,
}: {
  person: Person;
  room: Room;
}) {
  const r = person.resident;
  return (
    <div className="context-note">
      <small>{r.conditions.map((c) => profiles[c]).join(" · ")}</small>
    </div>
  );
}
