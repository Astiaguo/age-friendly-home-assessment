import { defineConfig } from "@playwright/test";
const port = process.env.AFH_TEST_PORT === "8754" ? 8754 : 8753;
export default defineConfig({
  testDir: "tests",
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 390, height: 844 },
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://127.0.0.1:${port}`,
          localStorage: [{ name: "afh.lang", value: "zh" }],
        },
      ],
    },
    hasTouch: true,
  },
  webServer: {
    command: `cd ../backend && ../.venv/bin/python -m uvicorn src.mobile:app --port ${port}`,
    url: `http://127.0.0.1:${port}/health`,
  },
});
