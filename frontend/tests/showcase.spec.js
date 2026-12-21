// Only the bundled fixtures are used here. No private photo paths or model calls.
import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

test("public walkthrough with synthetic observations", async ({
  page,
}, info) => {
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      animations: "disabled",
      path:
        process.env.AFH_GALLERY === "1"
          ? resolve("../docs/screens", name + ".png")
          : info.outputPath(name + ".png"),
    });
  };
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await expect(page.getByText("开始居家评估")).toBeVisible();
  await shot("start");
  await click("开始居家评估");
  await click("使用拐杖");
  await click("选择房间");
  await page.getByText("浴室", { exact: true }).click();
  await click("查看拍摄指引");
  await expect(page.locator(".viewfinder")).toBeVisible();
  await shot("guide");
  await click("不用照片，体验浴室示例");
  await click("分析并生成报告");
  await expect(page.locator("article").first()).toBeVisible();
  await shot("report");
  await click("下一步");
  await page.getByText("填写或修改报价").click();
  await page
    .locator(".quote-item")
    .filter({ hasText: "清通道" })
    .getByLabel("报价（元）")
    .fill("180");
  await page.getByText("填写或修改报价").click();
  await page.getByLabel("全屋预算（元）").fill("300");
  await expect(page.locator(".selected-jobs")).toContainText("清通道");
  await expect(page.locator(".deferred-jobs")).toContainText("装夜灯");
  await page.getByLabel("全屋预算（元）").blur();
  await expect(page.locator(".balance")).toHaveText("剩余 ¥120");
  await shot("budget");
  await click("返回报告");
  await click("编辑档案");
  await click("行动自如");
  await click("视力下降");
  await click("保存并查看报告");
  await expect(page.locator("article h2").first()).toHaveText("装夜灯");
  await click("下一步");
  await expect(page.getByLabel("全屋预算（元）")).toHaveValue("300");
  await expect(page.locator(".selected-jobs")).toContainText("装夜灯");
  await expect(page.locator(".deferred-jobs")).toContainText("清通道");
  await expect(page.locator(".balance")).toHaveText("剩余 ¥100");
  await shot("vision");
});
