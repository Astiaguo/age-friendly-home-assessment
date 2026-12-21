import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
process.chdir(
  new URL(".", import.meta.url).pathname
    .split("/")
    .map(decodeURIComponent)
    .join("/"),
);
execFileSync("../.venv/bin/python", ["../frontend/demo/compile.py"], {
  cwd: "../../backend",
  env: { ...process.env, PYTHONPATH: "." },
});
const site = await build({
  entryPoints: ["app.tsx"],
  absWorkingDir: process.cwd(),
  write: false,
  bundle: true,
  minify: true,
  format: "iife",
  jsx: "automatic",
  outdir: "site",
  loader: { ".jpg": "dataurl", ".png": "dataurl" },
});
const asset = (ext) => site.outputFiles.find((f) => f.path.endsWith(ext)).text;
mkdirSync("site", { recursive: true });
writeFileSync(
  "site/index.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'"><title>Age-Friendly Home</title><style>${asset(".css")}</style><div id="root"></div><script>${asset(".js").replaceAll("</script", "<\\/script")}</script></html>`,
);
