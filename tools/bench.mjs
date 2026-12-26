// frame rate of a race for one or more sites and quality levels: node tools/bench.mjs url level[,level] [track]
import { createRequire } from "node:module"; const { chromium } = createRequire("" + process.cwd() + "/x.js")("playwright");
const [url, levels = "med", track = "azure"] = process.argv.slice(2), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] }), p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
await p.goto(url + "?debug"); await p.waitForFunction(() => window.ok, null, { timeout: 30000 });
for (const lv of levels.split(",")) {
  await p.evaluate(([lv, track]) => { try { SAVE.settings ? (SAVE.settings.quality = lv) : 0; } catch {} G.gfx.set(lv); UI.run({ track, reverse: false, mode: "race", laps: 2, level: 0, rivals: 7, players: 1 }); }, [lv, track]);
  await p.waitForFunction(() => G.state === "race", null, { timeout: 25000 }); await p.keyboard.down("KeyW"); await p.waitForTimeout(3500);
  console.log(url, lv, JSON.stringify(await p.evaluate(() => new Promise((ok) => { let n = 0; const t = performance.now(), f = () => { n++; const d = performance.now() - t; d < 5000 ? requestAnimationFrame(f) : ok({ fps: Math.round(n / d * 1000), W: G.gfx.W, H: G.gfx.H, dyn: +G.gfx.dyn.toFixed(2), level: G.gfx.level, calls: G.gfx.calls, tris: G.gfx.tris }); }; requestAnimationFrame(f); })))); await p.keyboard.up("KeyW");
}
await b.close();
