#!/usr/bin/env node
// Batch recipe builder: node recipes/_kit/build.mjs jobs.json
// jobs.json = [{recipe_dir, out, ctx}, ...]  ->  writes each sub-composition HTML, prints a JSON report.
// One node process builds every recipe of a video (no per-beat process start-up).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as kit from "./kit.mjs";

const jobs = JSON.parse(readFileSync(process.argv[2], "utf8"));
const report = [];
for (const job of jobs) {
  const dir = resolve(job.recipe_dir);
  try {
    const recipe = JSON.parse(readFileSync(join(dir, "recipe.json"), "utf8"));
    const ctx = { fps: 30, width: 1080, height: 1920, assets: "assets", seed: 1, key: {}, ...job.ctx, recipe };
    const tplPath = join(dir, "template.html");
    const tpl = existsSync(tplPath) ? readFileSync(tplPath, "utf8") : "";
    const mod = await import(pathToFileURL(join(dir, "build.mjs")).href);
    const html = await mod.default(ctx, kit, tpl);
    if (typeof html !== "string" || !html.includes(`data-composition-id="${ctx.cid}"`)) {
      throw new Error("build() must return a scene whose root has data-composition-id=" + ctx.cid);
    }
    mkdirSync(dirname(job.out), { recursive: true });
    writeFileSync(job.out, html);
    report.push({ out: job.out, ok: true });
  } catch (e) {
    report.push({ out: job.out, ok: false, error: String(e && e.stack ? e.stack : e).slice(0, 1200) });
  }
}
process.stdout.write(JSON.stringify(report));
process.exitCode = report.every((r) => r.ok) ? 0 : 1;
