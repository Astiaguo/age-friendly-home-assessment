import { tr } from "./locale";
import {
  initial,
  type Room,
  profiles,
  questions,
  type Condition,
  type Hazard,
  type Report,
} from "./api";
import { Icon } from "./pages";

type Finding = Report["findings"][number];

// v1 findings are observations, not clinical grades or purchasing decisions.
const actions: Record<Hazard, [string, string]> = {
  door_threshold: [
    tr("看清入口高差"),
    tr(
      "找出平时容易碰脚或卡轮的位置。先量高差和可用宽度，再决定是否需要改造。",
    ),
  ],
  poor_night_lighting: [
    tr("照亮夜间通道"),
    tr(
      "先看看能否提前打开下一盏灯，让脚下的路连续可见。仍有暗处时，再考虑补灯。",
    ),
  ],
  floor_clutter: [
    tr("留出一条通路"),
    tr("从每天最常走的路线开始，移开挡路的小物件，把电线收至通道外。"),
  ],
  no_shower_anti_slip_mat: [
    tr("先看湿水后是否打滑"),
    tr("没有防滑垫也可能已有防滑地面。回想平时的使用感受，别特意试滑。"),
  ],
  no_toilet_grab_bar: [
    tr("找准起身时的支点"),
    tr(
      "如厕起身需要借力时，先确定惯用手的位置和移位空间，再请专业人员评估扶手。",
    ),
  ],
  no_shower_grab_bar: [
    tr("留意进出淋浴区时的支撑"),
    tr(
      "如果转身或进出时需要扶靠，请先确认可靠的支撑位置。不要把玻璃门把手当成扶手。",
    ),
  ],
};
const rank = { high: 0, medium: 1, low: 2 };

export function present(report: Report, conditions: Condition[]) {
  const uncertain = new Set(report.pending);
  const usesAid =
    conditions.includes("walker") ||
    conditions.includes("wheelchair") ||
    conditions.includes("cane");
  const mobility = usesAid || conditions.includes("fall_risk");
  const night = conditions.some((c) =>
    ["night_waking", "low_vision"].includes(c),
  );
  const before: string[] = [];
  const tips: string[] = [];
  if (
    usesAid &&
    (uncertain.has("door_threshold") ||
      uncertain.has("floor_clutter") ||
      report.findings.some(
        (f) => f.hazard === "door_threshold" || f.hazard === "floor_clutter",
      ))
  )
    before.push(
      tr(
        "先量入口高差和通道最窄处，确认辅助器具能通过。可能需要的空间调整费用未计入。",
      ),
    );
  if (
    mobility &&
    (uncertain.has("no_toilet_grab_bar") || uncertain.has("no_shower_grab_bar"))
  )
    before.push(tr("先问长者如厕或洗澡时在哪一步需要扶靠，再决定扶手位置。"));
  if (uncertain.has("poor_night_lighting")) {
    if (night)
      before.push(tr("先确认夜里能在迈步前照亮下一段路，尤其是门口和转角。"));
    else tips.push(tr("如果夜间会经过这里，可以让灯在迈步前亮起。"));
  }
  if (uncertain.has("no_shower_anti_slip_mat"))
    tips.push(tr("如果经常在这里洗澡，留意水是否流到落脚处，及时清理积水。"));
  const rows = [...report.findings].sort(
    (a, b) => rank[a.level] - rank[b.level],
  );
  return { rows, before, tips };
}

export function Summary({
  report,
  conditions,
  room,
  edit,
}: {
  report: Report;
  room: Room;
  conditions: Condition[];
  edit?: () => void;
}) {
  const { rows } = present(report, conditions);
  const [first, ...rest] = rows;
  const names: Record<Hazard, string> = {
    door_threshold: tr("改平门槛"),
    poor_night_lighting: tr("装夜灯"),
    floor_clutter: tr("清通道"),
    no_shower_anti_slip_mat: tr("淋浴区防滑"),
    no_toilet_grab_bar: tr("装马桶扶手"),
    no_shower_grab_bar: tr("装淋浴扶手"),
  };
  return (
    <div className="assessment">
      <div className="panel lead">
        <div className="eyeline">{tr("优先")}</div>
        <h2>{first ? names[first.hazard] : tr("暂无建议")}</h2>
      </div>
      {rest.length > 0 && (
        <div className="panel more-actions">
          {rest.map((row) => (
            <details key={row.id}>
              <summary>{names[row.hazard]}</summary>
              <p>{tr(row.hazard_zh)}</p>
            </details>
          ))}
        </div>
      )}
      {edit && (
        <button className="link" onClick={edit}>
          {tr("修改我的回答")}{" "}
        </button>
      )}
    </div>
  );
}
