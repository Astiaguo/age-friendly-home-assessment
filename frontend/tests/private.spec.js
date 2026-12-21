// Opt-in, local-only acceptance run. Never put personal paths or fixtures in version control.
import { replay } from "./replay";
import { test, expect } from "@playwright/test";
test.skip(
  !process.env.BED_PHOTO ||
    !process.env.BATH_PHOTO ||
    process.env.LOCAL_VISION !== "1",
  "requires local private fixtures",
);
test("private two-room walkthrough", async ({ page, request }) => {
  test.setTimeout(600000);
  page.setDefaultTimeout(45000);
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).click();
  let photos = 0,
    assessments = 0;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  page.on("request", (r) => {
    if (r.url().endsWith("/photo")) photos++;
    if (r.url().endsWith("/assessment")) assessments++;
  });
  const modes = ["行动自如", "使用拐杖", "使用助行器", "使用轮椅"];
  const profile = async (i) => {
    await page.getByLabel("称呼").fill("测试" + i);
    await click(modes[i]);
    await click("夜间经常起床");
    await page
      .getByLabel("起坐与移位")
      .selectOption(["independent", "support", "support", "assisted"][i]);
    await click(i ? "保存并查看报告" : "选择房间");
  };
  const review = async (name, path) => {
    await page.getByText(name, { exact: true }).click();
    await click("查看拍摄指引");
    const photo = () =>
      page
        .waitForResponse((r) => r.url().endsWith("/photo"), { timeout: 135000 })
        .then((r) => r.json());
    const qc = photo();
    await page.getByLabel("从相册选择").setInputFiles(path);
    const q = await qc;
    console.log(name, "QC", q.status, q.checks);
    expect(q.provider).toBe("ollama-local");
    const result = photo();
    await click("使用本地 AI 识别");
    const res = await result;
    console.log(name, "vision", res.status, res.answers, res.cues, res.message);
    expect(res.status).toBe("review");
    const answer = async (question, value) => {
      const choice = page
        .locator(".question")
        .filter({ hasText: question })
        .getByRole("button", { name: value, exact: true });
      // Leave matching model observations intact. Change only explicit corrections.
      if ((await choice.getAttribute("aria-pressed")) !== "true") {
        console.log(name, "review change", question, value);
        await choice.click();
      }
    };
    if (name === "卧室") {
      await page.getByLabel("家属补充").fill("没有夜灯，夜间照明不足");
      await click("提取信息");
      await click("采用 · 没有夜灯");
      await click("采用 · 夜间照明不足");
      await answer("妨碍通行", "否");
      await answer("入口有", "不确定");
    } else {
      for (const [question, value] of [
        ["马桶旁", "是"],
        ["淋浴区缺少扶手", "是"],
        ["淋浴区缺少防滑垫", "是"],
        ["入口有", "是"],
        ["妨碍通行", "否"],
        ["夜间", "不确定"],
      ])
        await answer(question, value);
    }
    const sent = page.waitForRequest((r) => r.url().endsWith("/assessment"));
    await click("分析并生成报告");
    const payload = (await sent).postDataJSON();
    const room = payload.home.spaces.at(-1);
    expect(room.visual).toEqual(res.visual);
    if (name === "浴室") {
      expect(res.answers.no_toilet_grab_bar).toBe("unclear");
      expect(res.answers.no_shower_grab_bar).toBe("unclear");
    }
    expect(room.answers.floor_clutter).toBe(false);
    if (name === "浴室") {
      expect(room.answers).toMatchObject({
        no_toilet_grab_bar: true,
        no_shower_grab_bar: true,
        no_shower_anti_slip_mat: true,
        door_threshold: true,
      });
    } else {
      expect(room.details.missing_night_light).toBe(true);
      expect(room.answers.poor_night_lighting).toBe(true);
    }

    await expect(page.locator(".reported")).toHaveCount(
      name === "卧室" ? 1 : 4,
    );
  };
  async function checkRecord() {
    await page.getByText("为什么先做这些？").click();
    const download = page.waitForEvent("download");
    await click("导出本次决策记录");
    const file = await download;
    const log = await replay(request, await file.path());
    expect(log.assessment.resident).not.toHaveProperty("label");
    expect(JSON.stringify(log)).not.toContain("data:image");
    await file.delete();
    await page.getByText("为什么先做这些？").click();
    return log;
  }
  await page.goto("/?replay=1");
  await click("开始居家评估");
  await profile(0);
  await review("卧室", process.env.BED_PHOTO);
  await click("＋ 添加房间");
  await review("浴室", process.env.BATH_PHOTO);
  const sums = [200, 800, 1900, 700];
  for (let i = 0; i < 4; i++) {
    if (i) {
      await click("＋ 添加长者");
      await profile(i);
    }
    await expect(page.locator(".reported")).toHaveCount(4);
    await click("补充长者使用情况");
    await page.getByText("如厕与洗浴", { exact: true }).click();
    const select = async (name, value) =>
      page
        .getByLabel(name, { exact: true })
        .selectOption(
          typeof value === "string" ? { label: value } : { index: value },
        );
    const na = "不涉及此活动",
      ok = "符合日常使用需求",
      unknown = "还不清楚";
    await select("如厕支撑", [na, 1, 1, 0][i]);
    await select("洗浴支撑", [na, na, 1, 0][i]);
    await select("洗浴坐位", i < 2 ? na : 1);
    await select("洗浴防滑", ok);
    await page.getByText("出入与通行", { exact: true }).click();
    await select("门槛与高差", i < 2 ? ok : unknown);
    await click("保存使用情况并重新评估");
    await expect(page.locator(".reported")).toHaveCount(4);
    await expect(page.locator("article")).toHaveCount([0, 1, 3, 1][i]);
    console.log(
      modes[i],
      "bath actions",
      await page.locator("article h2").allTextContents(),
    );
    await click("卧室");
    await expect(page.locator("article h2")).toHaveText("装夜灯");
    await click("下一步");
    await expect(page.getByText(new RegExp("合计 ¥" + sums[i]))).toBeVisible();
    await page.getByText("填写或修改报价").click();
    for (const cb of await page
      .locator(".quote-item input[type=checkbox]")
      .all())
      await cb.check();
    await page.getByText("填写或修改报价").click();
    for (const amount of [0, 600, 1000, 1900, 5000]) {
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/allocation") &&
          r.request().postDataJSON().limit === amount,
      );
      await page.getByLabel("全屋预算（元）").fill(String(amount));
      const { cases } = await (await response).json();
      const selected = cases[1];
      console.log(modes[i], amount, selected.ids, selected.total_cents / 100);
      if (amount === 600)
        expect(selected.ids).toEqual(
          [
            ["bedroom-1-T10"],
            ["bathroom-1-W02"],
            ["bathroom-1-W05"],
            ["bathroom-1-W05"],
          ][i],
        );
      expect(selected.total_cents).toBeLessThanOrEqual(amount * 100);
      expect(selected.total_cents / 100).toBe(
        [
          [0, 200, 200, 200, 200],
          [0, 600, 800, 800, 800],
          [0, 500, 700, 1900, 1900],
          [0, 500, 700, 700, 700],
        ][i][[0, 600, 1000, 1900, 5000].indexOf(amount)],
      );
      await expect(page.locator(".selected-jobs .allocation-line")).toHaveCount(
        selected.ids.length,
      );
      const saved = await checkRecord();
      expect(saved.decision.output.cases[1]).toEqual(selected);
      const panel = page.locator(".preference");
      const ask = (amount === 600 && i > 0) || (amount === 1000 && i === 2);
      await expect(panel).toHaveCount(ask ? 1 : 0);
      if (ask) {
        const choice = panel.getByRole("button").nth(1);
        const switched = page.waitForResponse(
          (r) =>
            r.url().endsWith("/allocation") &&
            r
              .request()
              .postDataJSON()
              .jobs.some((j) => j.first),
        );
        await choice.click();
        const after = (await (await switched).json()).cases[1];
        const wanted = i === 2 ? ["bathroom-1-W02"] : ["bedroom-1-T10"];
        if (amount === 1000) wanted.push("bedroom-1-T10");
        expect(after.ids).toEqual(wanted);
        const cost = i === 2 ? (amount === 600 ? 600 : 800) : 200;
        expect(after.total_cents).toBe(cost * 100);
        await expect(page.locator(".balance")).toHaveText(
          "剩余 ¥" + (amount - cost),
        );
        await expect(page.locator(".selected-jobs")).toContainText(
          i === 2 ? "装扶手" : "装夜灯",
        );
        const changed = await checkRecord();
        expect(changed.decision.output.cases[1]).toEqual(after);
        expect(changed.decision.preference.pick).toBe(wanted[0]);
        await click("重新选择");
        await click("说不清，按原方案");
        await expect(
          page.locator(".selected-jobs .allocation-line"),
        ).toHaveCount(selected.ids.length);
        await expect(page.locator(".balance")).toHaveText(
          "剩余 ¥" + (amount - selected.total_cents / 100),
        );
        await click("重新选择");
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390);
    }
    await click("返回报告");
    await click("浴室");
  }
  // Reverse one condition for the same person with the original home and budget.
  await click("测试1");
  await expect(page.locator("[data-rule=W02] h2")).toHaveText("装扶手");
  await click("补充长者使用情况");
  await page.getByText("如厕与洗浴", { exact: true }).click();
  await page
    .getByLabel("如厕支撑", { exact: true })
    .selectOption({ label: "不涉及此活动" });
  await click("保存使用情况并重新评估");
  await expect(page.locator("[data-rule=W02] .reported")).toHaveText(
    "马桶旁没有扶手",
  );
  await click("下一步");
  await expect(page.getByText("全屋预计花费 ¥200")).toBeVisible();
  await expect(page.getByLabel("全屋预算（元）")).toHaveValue("5000");
  await click("返回报告");
  await click("测试2");
  await click("下一步");
  await expect(page.getByText("全屋预计花费 ¥1900")).toBeVisible();
  await click("返回报告");
  await click("浴室");
  await click("补充长者使用情况");
  await page.getByText("如厕与洗浴", { exact: true }).click();
  await page
    .getByLabel("如厕支撑", { exact: true })
    .locator("..")
    .getByRole("checkbox")
    .check();
  await click("保存使用情况并重新评估");
  await click("下一步");
  await page.getByText("填写或修改报价").click();
  await page
    .locator(".quote-item")
    .filter({ hasText: "装扶手" })
    .getByLabel("报价（元）")
    .fill("800");
  await page.getByText("填写或修改报价").click();
  await page.getByLabel("全屋预算（元）").fill("600");
  await expect(page.locator(".balance")).toHaveText("已预留 ¥600");
  await expect(page.locator(".urgent-reserve")).toContainText("还差 ¥200");
  await expect(page.locator(".selected-jobs .allocation-line")).toHaveCount(0);
  const held = await checkRecord();
  expect(held.decision.output.cases[1].reserved_cents).toBe(60000);
  await page.getByLabel("全屋预算（元）").fill("1000");
  await expect(page.locator(".urgent-reserve")).toHaveCount(0);
  await expect(page.locator(".selected-jobs")).toContainText("装夜灯");
  await checkRecord();
  console.log("photo requests", photos, "assessments", assessments);
  expect(photos).toBe(4);
  expect(errors).toEqual([]);
});
