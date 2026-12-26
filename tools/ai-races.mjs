// 24 AI-only races (4 tracks, 2 directions, 3 levels): nobody may get stuck and everybody has to finish.
import { Race } from "../src/sim/race.ts"; import { TRACKS } from "../src/track/tracks.ts";
let bad = 0; const only = process.argv[2];
for (const d of TRACKS) if (!only || only === d.id) for (const rev of [false, true]) for (const level of [0, 1, 2]) {
  const r = new Race({ track: d.id, reverse: rev, mode: "race", level, rivals: 7, laps: 2, seed: level * 7 + 3, players: [{ car: ["pico", "vireo", "seraph"][level], name: "P" }], auto: true, rubber: false }); let t = 0, hits = 0, off = 0, air = 0, vmax = 0, short = 0; const max = 60 * 260;
  while (t++ < max && r.finish.some((f) => !f)) { r.step(1 / 60); for (const c of r.cars) { if (c.hit > 0.25) hits++; if (c.off) off++; if (c.airT > air) air = c.airT; if (c.speed > vmax) vmax = c.speed; if (c.onShort) short++; if (!isFinite(c.x)) throw "NaN"; } }
  const rs = r.cars.reduce((a, c) => a + c.resets, 0), nf = r.finish.filter((f) => !f).length; if (rs || nf) bad++;
  console.log(d.id.padEnd(6), rev ? "rev" : "   ", level, "lap", Math.min(...r.best).toFixed(1), "-", Math.max(...r.best).toFixed(1), "spread", (Math.max(...r.finish) - Math.min(...r.finish.filter(Boolean))).toFixed(1), "passes", r.passes.reduce((a, b) => a + b, 0), "hitfr", hits, "off", (off / t / 8 * 100).toFixed(1) + "%", "air", air.toFixed(2), "vmax", (vmax * 3.6).toFixed(0), "short", (short / t / 8 * 100).toFixed(1) + "%", rs || nf ? `STUCK ${rs} DNF ${nf}` : "ok"); }
console.log("problems:", bad);
