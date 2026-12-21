import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const browser = await chromium.launch();
const live = "https://astiaguo.github.io/age-friendly-home-assessment/#en";
try {
  for (const width of [390, 320, 430]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(6000);
    await page.goto(
      process.argv.includes("--live")
        ? live
        : new URL("./site/index.html", import.meta.url).href,
      { timeout: 45000 },
    );
    const check = async (name) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
        window.scrollTo(0, 0);
      });
      const text = (await page.locator("body").innerText()).replaceAll(
        "简体中文",
        "",
      );
      if (name === "budget")
        await page
          .locator(".selected-jobs")
          .evaluate((el) =>
            window.scrollTo(0, el.getBoundingClientRect().top - 12),
          );
      assert.doesNotMatch(text, /[一-龥]|undefined|NaN/);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (name && width === 390 && process.argv.includes("--live"))
        await page.screenshot({
          path: fileURLToPath(
            new URL("../../docs/screens/" + name + ".png", import.meta.url),
          ),
          animations: "disabled",
        });
    };
    const next = () => page.locator(".primary").last().click();
    await check("start");
    await page.locator(".home .link").click();
    await check();
    await next();
    await check("rooms");
    for (const stage of ["photo", "details", "report"]) {
      await next();
      for (const tab of await page.locator(".tabs button").all()) {
        await tab.click();
        await check();
        if (stage === "photo") {
          for (const pin of await page.locator(".annotated button").all()) {
            await pin.click();
            await check();
          }
        }
      }
      await page.locator(".tabs button").first().click();
      if (stage === "photo") await check("photo");
    }
    await next();
    await check("budget");
    await page.getByText("Edit quotes").click();
    await page.getByText("What if prices change by ±30%?").click();
    await check();
    await page.close();
  }
} finally {
  await browser.close();
}
