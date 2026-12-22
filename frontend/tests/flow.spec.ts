import { test, expect } from "@playwright/test";
const path = "/api/v2/assessment";
test("mobile profile, evidence, budget and request identity", async ({
  page,
}) => {
  await page.goto("/");
  const response = page.waitForResponse((r) => r.url().endsWith(path));
  await page.getByText("先看浴室示例").click();
  const report = (await (await response).json()).reports.s1;
  expect(report.findings[0].id).toContain("R-");
  await expect(page.getByText(report.trace_id, { exact: false })).toHaveCount(
    0,
  );
  await page.getByText("下一步").click();
  await expect(page.getByText("预计花费 ¥195")).toBeVisible();
  const next = page.waitForResponse((r) => r.url().endsWith(path));
  await page.getByRole("button", { name: "¥400" }).click();
  const result = await next;
  expect(result.request().postDataJSON()).toMatchObject({
    resident: { conditions: ["fall_risk"] },
    budgets: { s1: 400 },
    home: { mode: "demo" },
  });
  const data = (await result.json()).reports.s1;
  expect(data.trace_id).not.toBe(report.trace_id);
  await expect(page.getByText("预计花费 ¥355")).toBeVisible();
  await expect(page.locator(".trace")).toHaveCount(0);
  await page.getByRole("slider").fill("0");
  await expect(page.getByText("预计花费 ¥0")).toBeVisible();
  await page.getByText("重新选择长者情况").click();
  await page.getByText("夜间经常起床").click();
  await page.getByText("保存并查看报告").click();
  await expect(page.locator(".more-actions details")).toHaveCount(5);
});
test("narrow screen and service recovery", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.route("**" + path, (r) => r.abort(), { times: 1 });
  await page.getByText("先看浴室示例").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByText("重新尝试").click();
  await expect(page.locator(".more-actions details")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
test("latest budget wins even when previous reply is delayed", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("先看浴室示例").click();
  await page.getByText("下一步").click();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**" + path, async (route) => {
    const response = await route.fetch();
    if (route.request().postDataJSON().budgets.s1 === 100) await gate;
    await route.fulfill({ response });
  });
  const first = page.waitForRequest((r) => r.url().endsWith(path));
  await page.getByRole("button", { name: "¥100" }).click();
  await first;
  await page.getByRole("button", { name: "¥400" }).click();
  await expect(page.getByText("预计花费 ¥355")).toBeVisible();
  release();
  await expect(page.getByText("剩余 ¥45")).toBeVisible();
});
test("guided bedroom photo, quality rejection, manual review and budget", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("开始居家评估").click();
  await page.getByText("行动自如").click();
  await page.getByText("选择房间").click();
  await page.getByText("卧室", { exact: true }).click();
  await page.getByText("查看拍摄指引").click();
  const input = page.getByLabel("从相册选择");
  const dark = await page.locator(".viewfinder").screenshot();
  await input.setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: dark.subarray(0, 16),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  const frame = await page.screenshot({ animations: "disabled" });
  await input.setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: frame,
  });
  await page.getByText("对照照片手动核对").click();
  await expect(page.locator(".question")).toHaveCount(3);
  await page.getByRole("button", { name: "是", exact: true }).first().click();
  await page.getByRole("button", { name: "否", exact: true }).nth(1).click();
  await page.getByText("分析并生成报告").click();
  await expect(page.getByText("卧室评估报告")).toBeVisible();
  await expect(page.locator(".lead,.observation")).toHaveCount(1);
  await expect(page.getByText("顺手可以做")).toHaveCount(0);
  await expect(page.getByText("夜间通行时照明不足吗？")).not.toBeVisible();
  await page.getByText("补充长者使用情况").click();
  await page.getByText("出入与通行", { exact: true }).click();
  await page
    .getByLabel("门槛与高差", { exact: true })
    .selectOption({ label: "实际碰脚、卡轮或费力跨越" });
  await page.getByText("保存使用情况并重新评估").click();
  await page.getByText("下一步").click();
  await page.getByText("填写或修改报价").click();
  const threshold = page
    .locator("section.whole, .whole section")
    .filter({ hasText: "改平门槛" })
    .last();
  await threshold.getByLabel("报价（元）").fill("120");
  await expect(page.getByText("全屋预计花费 ¥120")).toBeVisible();
});
test("kitchen sample, edit observations and mark pending", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("home.png"),
  });
  await page.getByText("开始居家评估").click();
  await page.getByText("使用拐杖").click();
  await page.getByText("选择房间").click();
  await page.getByText("厨房", { exact: true }).click();
  await page.getByText("查看拍摄指引").click();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("guide.png"),
  });
  await page.getByText("不用照片，体验厨房示例").click();
  await expect(page.getByText("AI 分析演示 · 模拟观察")).toBeVisible();
  await page.getByRole("button", { name: "不确定" }).first().click();
  await page.getByText("分析并生成报告").click();
  await expect(page.getByText("厨房评估报告")).toBeVisible();
  await expect(page.getByText("模拟示例 · 非实拍识别")).toBeVisible();
  await expect(page.getByText("再问一句")).toBeVisible();
  await expect(page.getByText("入口有门槛或高差吗？")).not.toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("report.png"),
  });
});

test("local model consent, review and report without re-upload", async ({
  page,
}) => {
  let uploads = 0;
  await page.route("**/api/v1/photo", async (route) => {
    uploads++;
    const data = route.request().postDataJSON();
    if (uploads === 1) {
      expect(data.consent_host).toBeUndefined();
      await route.fulfill({
        json: { status: "ready", provider: "ollama-local" },
      });
    } else {
      expect(data.consent_host).toBe("ollama-local");
      await route.fulfill({
        json: {
          status: "review",
          cues: { K01: "高处放置的锅具或餐具" },
          answers: {
            door_threshold: "unclear",
            poor_night_lighting: "unclear",
            floor_clutter: true,
          },
        },
      });
    }
  });
  await page.goto("/");
  await page.getByText("开始居家评估").click();
  await page.getByText("行动自如").click();
  await page.getByText("选择房间").click();
  await page.getByText("厨房", { exact: true }).click();
  await page.getByText("查看拍摄指引").click();
  await page.getByLabel("从相册选择").setInputFiles({
    name: "guide.png",
    mimeType: "image/png",
    buffer: await page
      .locator(".viewfinder")
      .screenshot({ animations: "disabled" }),
  });
  await page.getByText("使用本地 AI 识别").click();
  await expect(page.getByText("AI 初步观察 · 请确认")).toBeVisible();
  await page.getByText("分析并生成报告").click();
  await expect(page.getByText("清通道")).toBeVisible();
  await expect(page.getByText("可选建议，不计入预算。")).toHaveCount(0);
  await expect(page.getByText("拿锅碗要踮脚或深弯腰吗？")).toBeVisible();
  await page
    .getByLabel("快速回答 · 厨具取放")
    .selectOption({ label: "常需深弯腰或高举" });
  await expect(page.getByText("锅碗放低")).toBeVisible();
  await page.getByText("下一步").click();
  await page.getByRole("slider").fill("400");
  await expect(page.getByLabel("全屋预算（元）")).toHaveValue("400");
  await expect(page.getByText(/全屋 2 项/)).toBeVisible();
  expect(uploads).toBe(2);
});

test("skipped checks give one next step, not a shopping list", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByText("开始居家评估").click();
  await page.getByText("使用轮椅").click();
  await page.getByText("选择房间").click();
  await page.getByText("查看拍摄指引").click();
  await page.getByText("不用照片，体验浴室示例").click();
  await expect(page.locator(".question")).toHaveCount(6);
  for (const b of await page.getByRole("button", { name: "不确定" }).all())
    await b.click();
  await page.getByText("分析并生成报告").click();
  await expect(page.getByText("暂时没有改造建议")).toBeVisible();
  await expect(page.locator(".estimate")).toHaveCount(0);
  await expect(page.getByText("再问一句")).toBeVisible();
  await expect(page.getByText(/待确认|待核实|零风险/)).toHaveCount(0);
  await expect(page.getByText(/本空间覆盖/)).toHaveCount(0);
  await page.getByText("补充或修改回答").click();
  await expect(page.locator(".question")).toHaveCount(6);
  for (const b of await page
    .getByRole("button", { name: "否", exact: true })
    .all())
    await b.click();
  await page.getByText("分析并生成报告").click();
  await expect(page.getByText("暂时没有改造建议")).toBeVisible();
  await expect(page.locator(".tips,.estimate")).toHaveCount(0);
});

test("budget cannot hide actions, including at zero", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByText("先看浴室示例").click();
  await expect(page.locator(".lead h2")).toBeVisible();
  const title = await page.locator(".lead h2").innerText();
  await page.screenshot({ path: info.outputPath("demo.png"), fullPage: true });
  await page.getByText("下一步").click();
  await page.getByRole("slider").fill("0");
  await expect(page.getByText("预计花费 ¥0")).toBeVisible();
  await page.getByText("上一步").click();
  await expect(page.locator(".lead h2")).toHaveText(title);
  await expect(page.getByText(/¥|预算/)).toHaveCount(0);
});

test("two real spaces and two residents reuse photos and isolate budgets", async ({
  page,
}, info) => {
  let uploads = 0;
  const bodies: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/v1/photo")) uploads++;
    if (r.url().endsWith(path)) bodies.push(r.postData()!);
  });
  await page.goto("/");
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("开始居家评估");
  await click("行动自如");
  await page.getByLabel("称呼").fill("家人 A");
  await click("选择房间");
  await click("查看拍摄指引");
  const frame = await page
    .locator(".viewfinder")
    .screenshot({ animations: "disabled" });
  await page
    .getByLabel("从相册选择")
    .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: frame });
  await click("对照照片手动核对");
  await page
    .locator(".question")
    .filter({ hasText: "马桶旁" })
    .getByRole("button", { name: "是", exact: true })
    .click();
  await click("分析并生成报告");
  await expect(page.locator("[data-rule=W02] .reported")).toHaveText(
    "马桶旁没有扶手",
  );
  await click("＋ 添加房间");
  await page.getByText("卧室", { exact: true }).click();
  await click("查看拍摄指引");
  await expect(page.getByText(/不用照片，体验/)).toHaveCount(0);
  await page.getByLabel("从相册选择").setInputFiles({
    name: "second.png",
    mimeType: "image/png",
    buffer: frame,
  });
  await click("对照照片手动核对");
  await page.getByRole("button", { name: "是", exact: true }).last().click();
  await click("分析并生成报告");
  await expect(page.locator(".lead h2")).toHaveText("装夜灯");
  await click("下一步");
  await click("卧室");
  await page.getByRole("slider").fill("400");
  await click("浴室");
  await expect(page.getByText("全屋预计花费 ¥200")).toBeVisible();
  await expect(page.locator(".selected-jobs")).not.toContainText("装夜灯");
  await click("全屋");
  await expect(page.locator(".selected-jobs")).toContainText("装夜灯");
  await expect(page.getByText("全屋预计花费 ¥200")).toBeVisible();
  await click("上一步");
  await click("＋ 添加长者");
  await page.getByLabel("称呼").fill("家人 B");
  await click("使用助行器");
  await page.getByLabel("起坐与移位").selectOption("support");
  await click("保存并查看报告");
  await expect(page.getByText(/先确认起床/)).toHaveCount(0);
  await expect(page.getByText(/¥|预算/)).toHaveCount(0);
  await click("下一步");
  await click("卧室");
  await expect(page.getByRole("slider")).toHaveValue("2000");
  await click("上一步");
  await click("浴室");
  await expect(page.locator("[data-rule=W02] .reported")).toHaveText(
    "马桶旁没有扶手",
  );
  await page.screenshot({ path: info.outputPath("house.png") });
  await click("补充长者使用情况");
  await page.getByText("如厕与洗浴", { exact: true }).click();
  await page
    .getByLabel("如厕支撑", { exact: true })
    .selectOption({ label: "唯一借力点已松脱或失稳" });
  await click("保存使用情况并重新评估");
  await expect(page.locator(".urgent")).toBeVisible();
  await expect(page.locator(".urgent h2")).toHaveText("装扶手");
  await expect(page.getByText(/别独自冒险|matrix-1.1/)).toHaveCount(0);
  await click("家人 A");
  await expect(page.locator("[data-rule=W02] .reported")).toHaveText(
    "马桶旁没有扶手",
  );
  await expect(page.locator(".urgent")).toHaveCount(0);
  await expect(page.getByText(/先问清起身/)).toHaveCount(0);
  await click("卧室");
  await expect(page.getByText(/¥|预算/)).toHaveCount(0);
  await click("下一步");
  await click("卧室");
  await expect(page.getByRole("slider")).toHaveValue("400");
  await click("上一步");
  expect(uploads).toBe(2);
  expect(bodies.every((b) => !b.includes("image") && !b.includes("家人"))).toBe(
    true,
  );
  const data = JSON.parse(bodies.at(-1)!);
  expect(data.home.spaces).toHaveLength(2);
  expect(data.home).toEqual(JSON.parse(bodies.at(-2)!).home);
  await click("修改我的回答");
  await page.getByRole("button", { name: "否", exact: true }).last().click();
  await click("分析并生成报告");
  await click("家人 B");
  await expect(page.getByText("暂时没有改造建议")).toBeVisible();
  expect(uploads).toBe(2);
  page.once("dialog", (d) => d.accept());
  await click("结束评估");
  await click("开始居家评估");
  await expect(page.getByLabel("称呼")).toHaveValue("长者 1");
});

test("guided supplement preserves first photo and resolves family conflict", async ({
  page,
}, info) => {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  let count = 0;
  await page.route("**/api/v1/photo", async (route) => {
    count++;
    const body = route.request().postDataJSON();
    expect(body.text).toBeUndefined();
    if (!body.consent_host) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      json: {
        status: "review",
        labels: { T02: "地垫", path_objects: "地面杂物" },
        visual: ["T02"],
        points: [{ code: "T02", x: 500, y: 700 }],
        answers: {
          door_threshold: count === 2 ? true : false,
          no_toilet_grab_bar: count === 2 ? "unclear" : true,
        },
      },
    });
  });
  // Use real quality checks and substitute only the provider and visual output.
  await page.route("**/api/v1/photo", async (route) => {
    if (route.request().postDataJSON().consent_host) {
      await route.fallback();
      return;
    }
    count++;
    const r = await route.fetch();
    await route.fulfill({
      response: r,
      json: { ...(await r.json()), provider: "ollama-local" },
    });
  });
  await page.goto("/");
  await click("开始居家评估");
  await click("行动自如");
  await click("选择房间");
  await click("查看拍摄指引");
  await click("马桶两侧");
  const frame = await page
    .locator(".viewfinder")
    .screenshot({ animations: "disabled" });
  const photo = async () => {
    await page.getByLabel("从相册选择").setInputFiles({
      name: "frame.png",
      mimeType: "image/png",
      buffer: frame,
    });
    await expect(page.getByText("✓ 清晰度通过")).toBeVisible();
    await page.screenshot({ path: info.outputPath("checks.png") });
    await click("使用本地 AI 识别");
  };
  await photo();
  await expect(page.locator(".pin-row")).toHaveCount(1);
  await click("删除标注");
  await page.getByLabel("补充标注").selectOption("path_objects");
  await page.locator(".pin-image img").click({ position: { x: 40, y: 40 } });
  await expect(page.locator(".pin-row")).toContainText("已编辑");
  await click("补拍马桶两侧");
  await photo();
  await expect(page.getByRole("button", { name: "照片 2" })).toBeVisible();
  await page
    .getByLabel("家属补充")
    .fill("马桶旁有扶手，地砖是防滑砖，洗完澡偶尔有积水");
  await click("提取信息");
  await expect(page.getByText("两种说法不同，选哪一个？")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "请先处理上方的补充内容" }),
  ).toBeDisabled();
  await page.screenshot({ path: info.outputPath("fusion.png") });
  await click("采用 · 马桶旁有扶手");
  await click("采用 · 使用防滑砖");
  await click("采用 · 有积水");
  const sent = page.waitForRequest((r) => r.url().endsWith(path));
  await click("分析并生成报告");
  const body = (await sent).postDataJSON();
  expect(JSON.stringify(body)).not.toContain("data:image");
  expect(body.home.spaces[0].answers).toMatchObject({
    floor_clutter: true,
    door_threshold: true,
    no_toilet_grab_bar: false,
  });
  expect(body.home.spaces[0].details).toEqual({
    standing_water: true,
    anti_slip_tile: true,
  });
  expect(JSON.stringify(body)).not.toContain("洗完澡偶尔");
  await expect(page.locator("[data-rule=T03] .reported")).toBeVisible();
  await click("修改我的回答");
  await expect(
    page.getByText("家属文字", { exact: true }).first(),
  ).toBeVisible();
  expect(count).toBe(4);
});

test("secure in-page framing releases camera after capture", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const c = document.createElement("canvas");
    c.width = 360;
    c.height = 270;
    const ctx = c.getContext("2d")!;
    function paint() {
      ctx.fillStyle = "#888";
      ctx.fillRect(0, 0, 360, 270);
      ctx.fillStyle = "#222";
      ctx.fillRect(50, 50, 200, 160);
      requestAnimationFrame(paint);
    }
    paint();
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const stream = c.captureStream(10);
        const track = stream.getVideoTracks()[0];
        const stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          document.body.dataset.stopped = "yes";
        };
        return stream;
      },
    });
  });
  await page.goto("/");
  for (const label of [
    "开始居家评估",
    "行动自如",
    "选择房间",
    "查看拍摄指引",
    "开启实时引导",
  ])
    await page.getByRole("button", { name: label, exact: true }).click();
  await expect(page.locator("video")).toBeVisible();
  await expect(page.locator("video")).toHaveJSProperty("videoWidth", 360);
  await page.getByText("拍下这一张").click();
  await expect(page.locator("body")).toHaveAttribute("data-stopped", "yes");
  await expect(page.getByText("照片已通过质检")).toBeVisible();
});

test("confirmed family water overrides an otherwise clear review", async ({
  page,
}) => {
  await page.goto("/");
  for (const label of [
    "开始居家评估",
    "使用拐杖",
    "选择房间",
    "查看拍摄指引",
    "不拍照，直接填写",
  ])
    await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByLabel("家属补充").fill("地面是防滑砖，但湿了以后还是会打滑");
  await page.getByText("提取信息").click();
  await page.getByText("采用 · 使用防滑砖").click();
  await page.getByText("采用 · 使用时会打滑").click();
  for (const b of await page
    .getByRole("button", { name: "否", exact: true })
    .all())
    await b.click();
  await page.getByText("分析并生成报告").click();
  await expect(page.locator("[data-rule=W03] .reported")).toBeVisible();
  await expect(page.getByText("本次未发现明确问题")).toHaveCount(0);
});

test("matrix demo ranks the same observations by functional needs", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByText("先看浴室示例").click();
  await page.getByText("按家人情况评估").click();
  await expect(page.locator("article").first()).toContainText("通道");
  await page.getByText("＋ 添加长者").click();
  await page.getByText("视力下降").click();
  await page.getByText("保存并查看报告").click();
  await expect(page.locator("article").first()).toContainText("照明与眩光");
  await expect(page.locator("article h2").first()).toHaveText("装夜灯");
  await page
    .locator("article")
    .first()
    .screenshot({ path: info.outputPath("evidence.png") });
});

test("manual review keeps every positive and removes corrected answers", async ({
  page,
}, info) => {
  await page.goto("/");
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const name of [
    "开始居家评估",
    "行动自如",
    "选择房间",
    "查看拍摄指引",
    "不拍照，直接填写",
  ])
    await click(name);
  const mark = async (text: string, name: string) =>
    page
      .locator(".question")
      .filter({ hasText: text })
      .getByRole("button", { name, exact: true })
      .click();
  await mark("马桶旁", "是");
  await mark("夜间", "是");
  await click("分析并生成报告");
  const reported = page.locator(".reported");
  await expect(reported).toHaveCount(2);
  await expect(page.getByText("马桶旁没有扶手", { exact: true })).toBeVisible();
  await expect(page.getByText("夜间照明不足", { exact: true })).toBeVisible();
  await expect(page.getByText("装夜灯", { exact: true })).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("two-facts.png"),
    fullPage: true,
  });
  await click("下一步");
  await page.getByText(/还没算进预算的情况/).click();
  await expect(page.getByText(/浴室 · 马桶旁没有扶手/)).toBeVisible();
  await expect(page.locator(".selected-jobs")).not.toContainText("装扶手");
  await click("上一步");
  await click("修改我的回答");
  for (const b of await page
    .getByRole("button", { name: "是", exact: true })
    .all())
    await b.click();
  await click("分析并生成报告");
  await expect(reported).toHaveCount(6);
  for (const key of ["T01", "T05", "T10", "W02", "W03", "W04"])
    await expect(
      page.locator('[data-rule="' + key + '"] .reported'),
    ).toBeVisible();
  await click("修改我的回答");
  await mark("马桶旁", "否");
  await mark("淋浴区缺少扶手", "不确定");
  await click("分析并生成报告");
  await expect(reported).toHaveCount(4);
  await expect(page.locator("[data-rule=W02],[data-rule=W04]")).toHaveCount(0);
  await click("修改我的回答");
  await mark("马桶旁", "是");
  await click("分析并生成报告");
  await page
    .getByLabel("使用情况 · 如厕支撑", { exact: true })
    .selectOption({ index: 1 });
  await expect(page.locator("[data-rule=W02] h2")).toHaveText("装扶手");
  await click("下一步");
  await page.locator("summary").filter({ hasText: "填写或修改报价" }).click();
  await expect(
    page.locator(".quote-item").filter({ hasText: "装扶手" }),
  ).toHaveCount(1);
});

test("profile change alone changes which equal-grade work fits", async ({
  page,
}) => {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await click("先看浴室示例");
  await click("按家人情况评估");
  await click("编辑档案");
  await click("使用轮椅");
  await click("保存并查看报告");
  await click("下一步");
  await page.getByLabel("全屋预算（元）").fill("200");
  await page.getByText("填写或修改报价").click();
  const quote = page
    .locator(".quote-item")
    .filter({ hasText: "清通道" })
    .getByLabel("报价（元）");
  await quote.fill("200");
  const chosen = page.locator(".selected-jobs");
  await expect(chosen).toContainText("清通道");
  await expect(chosen).not.toContainText("装夜灯");
  await click("返回报告");
  await click("编辑档案");
  await click("行动自如");
  await click("视力下降");
  await click("保存并查看报告");
  await click("下一步");
  await expect(page.getByLabel("全屋预算（元）")).toHaveValue("200");
  await expect(chosen).toContainText("装夜灯");
  await expect(chosen).not.toContainText("清通道");
  await page.getByText("填写或修改报价").click();
  await expect(quote).toHaveValue("200");
});
