import { english } from "../src/locale";
// Reviewed against the five bundled photos. Coordinates are percentages of each
// original frame. Only the editable scenario, never a marker, can trigger spending.
const l = (en: string, zh: string) => (english ? en : zh);
export type Spot = {
  x: number;
  y: number;
  rule?: string;
  title: string;
  note: string;
};
export const photos: Record<string, Spot[]> = {
  bathroom: [
    {
      x: 43,
      y: 62,
      rule: "W02",
      title: l("No grab bar visible by the toilet", "马桶旁没看到扶手"),
      note: l(
        "The vanity and glass screen flank the toilet. Neither shows a dedicated handhold for standing up.",
        "马桶夹在洗手台和玻璃隔断之间，起身时手边没有明显的专用扶手。",
      ),
    },
    {
      x: 68,
      y: 71,
      rule: "W07",
      title: l("Water could reach the walkway", "洗澡水可能流到过道"),
      note: l(
        "The shower opens onto the tiles without a visible lip. Check where water runs during a shower.",
        "淋浴出口没看到挡水条。留意洗澡时水会不会流到马桶前。",
      ),
    },
    {
      x: 78,
      y: 81,
      rule: "W03",
      title: l("The mat is outside the shower", "地垫在淋浴区外"),
      note: l(
        "No mat is visible inside. Floor grip when wet depends on the surface.",
        "淋浴区内没看到防滑垫。地砖湿了是否打滑，要看实际使用情况。",
      ),
    },
    {
      x: 51,
      y: 48,
      rule: "W04",
      title: l("No clear shower handhold", "淋浴区没看到专用扶手"),
      note: l(
        "The shower fittings are visible. Check for a secure grip within reach when turning.",
        "能看到花洒和水管，转身时手边是否有稳固支撑还不清楚。",
      ),
    },
  ],
  bedroom: [
    {
      x: 41,
      y: 84,
      rule: "T01",
      title: l("A basket and light sit by the bed", "床边的篮子和灯容易绊脚"),
      note: l(
        "Move both away from the first step out of bed.",
        "把篮子和灯挪出下床落脚的位置。",
      ),
    },
    {
      x: 69,
      y: 61,
      rule: "R01",
      title: l("The desk borders one side of the bed", "书桌贴着床侧"),
      note: l(
        "Leave the usual side clear for standing up or transferring to a wheelchair.",
        "从这一侧上下床，书桌可能挡住起身或轮椅移位的空间。",
      ),
    },
    {
      x: 13,
      y: 61,
      rule: "T10",
      title: l("Check the route after lights out", "留意关灯后的走道"),
      note: l(
        "The bedside lights are on. Check whether the route to the door stays lit at night.",
        "照片里床头灯亮着。关灯后能不能看清通往门口的路，还要看平时的情况。",
      ),
    },
  ],
  living: [
    {
      x: 70,
      y: 73,
      rule: "T02",
      title: l("A rug edge crosses the route", "走动时会经过地毯边缘"),
      note: l(
        "Check whether the edge catches shoes, a cane or wheels.",
        "留意鞋尖、杖尖或轮子会不会卡在地毯边。",
      ),
    },
    {
      x: 58,
      y: 65,
      rule: "T01",
      title: l("The coffee table narrows the path", "茶几占了沙发前的通道"),
      note: l(
        "There’s little loose clutter. The table and dining chairs are the main things to walk around.",
        "地面杂物不多，主要是茶几和餐椅让人需要绕行。",
      ),
    },
    {
      x: 79,
      y: 69,
      title: l("TV stand on wheels", "电视架带轮子"),
      note: l(
        "Keep the feet clear of the route and check the wheel locks.",
        "支架脚伸向走道，挪到边上并检查脚轮是否锁好。",
      ),
    },
  ],
  hallway: [
    {
      x: 9,
      y: 91,
      rule: "T01",
      title: l("A cord runs along the floor", "墙边有一段落地电线"),
      note: l(
        "The cord and foot switch sit opposite the runner. Secure the cord along the wall.",
        "地毯对面有电线和脚踏开关，靠墙走也可能踢到。把线固定在墙边。",
      ),
    },
    {
      x: 43,
      y: 89,
      rule: "T02",
      title: l("The runner sits off center", "长地毯偏在过道一侧"),
      note: l(
        "One edge runs through the walking line. Check for curling or slipping.",
        "地毯长边正好压在行走路线上，留意卷边或滑动。",
      ),
    },
    {
      x: 81,
      y: 57,
      rule: "T06",
      title: l("The cabinet projects into the hall", "柜面向过道突出"),
      note: l(
        "Leave room beside the cabinet for walking aids. No continuous rail is visible.",
        "给助行器留出通行空间。沿途没看到连续扶手。",
      ),
    },
  ],
  kitchen: [
    {
      x: 38,
      y: 37,
      title: l("Pendant above the counter", "吊灯悬在台面上方"),
      note: l(
        "It hangs over the counter, away from the main aisle. Check head clearance when leaning over the sink.",
        "吊灯在台面上方，没垂在过道中央。弯腰靠近水槽时留意会不会碰头。",
      ),
    },
    {
      x: 19,
      y: 28,
      rule: "K01",
      title: l("Storage above shoulder level", "吊柜和高架取物可能费力"),
      note: l(
        "Keep everyday dishes within easy reach. The photo cannot establish reach height.",
        "常用碗碟放到伸手就够得到的位置，避免踩凳子取物。",
      ),
    },
    {
      x: 54,
      y: 75,
      rule: "K02",
      title: l("Counters surround the turning area", "三面台面围住转身区"),
      note: l(
        "Check the turn with a walking aid. No dedicated support rail is visible by the counter.",
        "台面边没看到专用扶手。重点看用助行器时能不能转身、端锅时能不能站稳。",
      ),
    },
  ],
};
