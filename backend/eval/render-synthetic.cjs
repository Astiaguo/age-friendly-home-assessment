// Deterministic paired visual test fixtures. No private images or model responses.
const { chromium } = require("../../frontend/node_modules/playwright");
const fs = require("node:fs"),
  path = require("node:path");
const out = process.argv[2];
const groups = [
  ["floor_clutter", "T01", "independent", "low"],
  ["floor_clutter", "T01", "cane", "medium"],
  ["floor_clutter", "T01", "walker", "medium"],
  ["floor_clutter", "T01", "independent", "low"],
  ["door_threshold", "T05", "wheelchair", "high"],
  ["door_threshold", "T05", "independent", "high"],
  ["no_toilet_grab_bar", "W02", "walker", "high"],
  ["no_toilet_grab_bar", "W02", "independent", "medium"],
  ["no_shower_grab_bar", "W04", "cane", "high"],
  ["no_shower_grab_bar", "W04", "independent", "medium"],
  ["no_shower_anti_slip_mat", "W03", "independent", "high"],
  ["no_shower_anti_slip_mat", "W03", "wheelchair", "high"],
];
function draw(i, pos) {
  const tile = ["#c2d3dc", "#e6d4c4", "#c8d6c8", "#ddd8cf"][i % 4];
  const x = i % 2 ? 106 : 62,
    y = 250;
  const rect = (a, b, w, h, c, r = 0) =>
    '<rect x="' +
    a +
    '" y="' +
    b +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    c +
    '"/>';
  const p = (d, c, s = "none", w = 1) =>
    '<path d="' +
    d +
    '" fill="' +
    c +
    '" stroke="' +
    s +
    '" stroke-width="' +
    w +
    '" stroke-linejoin="round" stroke-linecap="round"/>';
  const oval = (x, y, a, b, c) =>
    '<ellipse cx="' +
    x +
    '" cy="' +
    y +
    '" rx="' +
    a +
    '" ry="' +
    b +
    '" fill="' +
    c +
    '"/>';
  const rail = (a, b, c, d) =>
    [
      oval(a, b, 14, 14, "#666f77"),
      oval(c, d, 14, 14, "#666f77"),
      p("M" + a + " " + b + " L" + c + " " + d, "none", "#273640", 16),
      p(
        "M" + a + " " + (b - 2) + " L" + c + " " + (d - 2),
        "none",
        "#edf3f5",
        7,
      ),
    ].join("");
  let s = rect(0, 0, 448, 448, tile);
  if (i < 6) {
    s +=
      p("M0 0 L" + x + " 50 H" + (x + 235) + " L448 0", "#f5f2eb") +
      rect(x, 50, 235, y - 50, "#e6e0d6");
    s += p("M0 448V352L" + x + " 245h235L448 352v96", "#ae8d6c");
    for (let j = -3; j <= 7; j++)
      s += p(
        "M" + (x + j * 46) + " 245L" + (3 * j * 46 - 132) + " 448",
        "none",
        "#7f664d",
        1,
      );
    s +=
      rect(x + 63, 59, 111, 190, "#594637") +
      rect(x + 71, 68, 95, 177, "#f3ece0");
    if (i >= 4) {
      s +=
        rect(x + 75, 71, 87, 128, "#98b7bc") +
        rect(x + 75, 199, 87, 46, "#d5cfc3") +
        p("M" + (x + 73) + " 69l-41 -30v234l41 -28z", "#8a5f40") +
        oval(x + 43, 163, 5, 6, "#d2ac66");
      if (pos)
        s +=
          rect(x + 61, 236, 116, 21, "#643c24") +
          rect(x + 61, 233, 116, 7, "#cea677");
    } else {
      s +=
        rect(x + 78, 76, 81, 79, "#d6c6b5") +
        rect(x + 78, 167, 81, 68, "#d6c6b5") +
        oval(x + 149, 160, 5, 5, "#503528");
      if (pos)
        for (let k = 0; k < 3; k++) {
          let a = 100 + ((i * 27 + 83 * k) % 222),
            b = 260 + k * 47;
          s +=
            oval(a + 14, b + 30, 51, 12, "#785946") +
            rect(
              a - 22,
              b - 9,
              72,
              45,
              ["#7f4533", "#305875", "#aa672b"][k],
              3,
            ) +
            p(
              "M" + (a - 22) + " " + (b - 9) + "l14 -15h70l-12 15z",
              "#e8bc85",
            ) +
            rect(a + 7, b - 23, 12, 46, "#dfc390");
        }
    }
    s +=
      oval(x + 112, 25, 39, 10, "#fff") +
      rect(395, 116, 34, 82, "#685744") +
      rect(399, 120, 26, 74, "#f6f2e9");
  } else {
    for (let j = 0; j < 8; j++)
      s +=
        rect(64 * j, 0, 2, 448, "#f1f3f3") + rect(0, 64 * j, 448, 2, "#f1f3f3");
    s += rect(0, 300, 448, 148, "#999b99");
    for (let k = -2; k <= 6; k++)
      s +=
        p(
          "M" + k * 75 + " 301L" + (k * 130 - 160) + " 448",
          "none",
          "#dedfda",
          2,
        ) + rect(0, 300 + k * 42, 448, 2, "#dedfda");
    if (i < 8) {
      s +=
        oval(220, 375, 99, 24, "#787b79") +
        rect(148, 109, 148, 122, "#f8faf9", 16) +
        rect(141, 110, 161, 16, "#ffffff", 6) +
        rect(243, 136, 32, 9, "#909899", 5);
      s +=
        p(
          "M139 249Q128 294 176 317L168 362Q215 395 276 362L268 317Q315 291 305 249Z",
          "#eef2f4",
        ) +
        oval(222, 253, 90, 50, "#ffffff") +
        oval(222, 252, 68, 35, "#a2aab1") +
        oval(222, 257, 62, 27, "#dbe8eb");
      if (!pos) s += rail(52, 117, 52, 258) + rail(389, 117, 389, 258);
    } else {
      s +=
        p("M145 184V42H221V58", "none", "#384854", 8) +
        oval(221, 61, 52, 12, "#53636a") +
        oval(221, 65, 49, 7, "#ecf3f6");
      for (let k = 0; k < 8; k++)
        s += rect(184 + 10 * k, 69, 2, 8, "#516064", 1);
      s +=
        rect(107, 182, 93, 16, "#596779", 7) +
        p("M175 196C183 348 43 326 75 134", "none", "#606c71", 5) +
        p("M75 140l12 -39", "none", "#f6f8f9", 14) +
        oval(89, 99, 16, 20, "#868f95");
      s +=
        rect(322, 98, 93, 7, "#52626e") +
        rect(339, 56, 22, 42, "#295059", 5) +
        rect(373, 63, 25, 35, "#c18049", 5) +
        oval(362, 389, 17, 10, "#404a4b");
      if (i < 10 && !pos) s += rail(244, 212, 399, 212);
      if (i >= 10 && !pos) {
        s += p("M112 322H307L354 408H62Z", "#387c86");
        for (let a = 0; a < 9; a++)
          for (let b = 0; b < 5; b++)
            s += oval(121 + a * 22, 333 + b * 15, 4, 3, "#9ccacf");
      }
    }
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448">' +
    (i % 2 ? '<g transform="translate(448 0) scale(-1 1)">' : "<g>") +
    s +
    "</g></svg>"
  );
}
(async () => {
  if (!out) throw Error("Supply a new output directory");
  fs.mkdirSync(path.join(out, "images"), { recursive: true });
  if (fs.existsSync(path.join(out, "cases.json")))
    throw Error("Choose an unused directory");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
        viewport: { width: 448, height: 448 },
      }),
      cases = [];
    for (const [i, [key, rule, condition, severity]] of groups.entries())
      for (const pos of [false, true]) {
        const photo =
          "images/" + String(cases.length + 1).padStart(2, "0") + ".png";
        await page.setContent(
          '<body style="margin:0">' + draw(i, pos) + "</body>",
        );
        await page.screenshot({ path: path.join(out, photo) });
        const status = pos
          ? { T01: 2, T05: "U", W03: "U", W02: "Q", W04: "Q" }[rule]
          : "Q";
        cases.push({
          household: "template-" + (i + 1),
          photo,
          room: i < 6 ? "hallway" : "bathroom",
          split: "test",
          labels: { [key]: pos },
          conditions: [condition],
          grades: { [rule]: status },
          expected_severity: pos ? severity : "none",
        });
      }
    fs.writeFileSync(
      path.join(out, "cases.json"),
      JSON.stringify(cases, null, 2),
    );
  } finally {
    await browser.close();
  }
})();
