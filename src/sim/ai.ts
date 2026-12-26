import { clamp, damp, lerp, mod, wrapPi } from "../core/math.ts";
import type { Car, Input } from "./car.ts";

export interface Mind { name: string; pace: number; brave: number; block: number; slip: number; line: number; nitro: number; risk: number }
// Five ways of driving. pace: corner speed, brave: how late they brake and pass, block: defends, slip: mistakes, risk: takes the shortcut
export const MINDS: Record<string, Mind> = {
  surgeon: { name: "Surgeon", pace: 1.0, brave: 0.35, block: 0.2, slip: 0.25, line: 0.2, nitro: 0.8, risk: 0.1 },
  bully: { name: "Bully", pace: 0.985, brave: 0.95, block: 0.85, slip: 0.8, line: 0.5, nitro: 0.6, risk: 0.3 },
  hunter: { name: "Hunter", pace: 0.995, brave: 0.7, block: 0.3, slip: 0.5, line: 0.3, nitro: 0.95, risk: 0.35 },
  gambler: { name: "Gambler", pace: 1.005, brave: 0.85, block: 0.4, slip: 1.1, line: 0.8, nitro: 1.0, risk: 0.9 },
  wall: { name: "Wall", pace: 0.975, brave: 0.4, block: 1.0, slip: 0.3, line: 0.4, nitro: 0.5, risk: 0.05 },
};
export const LEVELS = [{ id: "easy", name: "Rookie", pace: 0.8, top: 0.895 }, { id: "medium", name: "Pro", pace: 0.89, top: 0.945 }, { id: "hard", name: "Master", pace: 0.985, top: 0.995 }];
export class Driver {
  off = 0; goal = 0; t = 0; err = 0; errT = 0; next: number; short = false; seed: number; r: () => number; mind: Mind; level: number; car: Car;
  constructor(car: Car, mind: Mind, level: number, r: () => number) { this.car = car; this.mind = mind; this.level = level; this.r = r; this.seed = r() * 100; this.next = 6 + r() * 16; this.goal = (r() - 0.5) * 2 * mind.line; }
  think(dt: number, cars: Car[], inp: Input) {
    const c = this.car, T = c.track, m = this.mind, main = T.main, v = c.speed, st = main.step, lv = LEVELS[this.level]; this.t += dt;
    // small human mistakes: a late brake or a wide line, more often under pressure
    this.next -= dt; if (this.next < 0) { this.next = (9 + this.r() * 22) / (m.slip * (1.5 - this.level * 0.35)); this.errT = 0.7 + this.r() * 0.9; this.err = this.r() < 0.5 ? 1 : -1; } this.errT -= dt; const slip = this.errT > 0 ? 1 : 0;
    // neighbours: pass, defend, leave room
    let goal = this.goal, block = 0; const hw = main.val(main.hw, c.u) - 1.6, base = main.val(T.line.lat, c.u);
    if (!c.onShort) for (const o of cars) {
      if (o === c || o.onShort || o.ghost) continue; let d = (o.prog % main.n + main.n) % main.n - (c.prog % main.n + main.n) % main.n; d = (mod(d + main.n / 2, main.n) - main.n / 2) * st;
      const side = o.lat - c.lat;
      if (d > 0 && d < 9 + v * (0.28 + m.brave * 0.22) && Math.abs(side) < 2.7) { const gapR = hw - o.lat, gapL = hw + o.lat, dir = Math.abs(gapR - gapL) < 2 ? (base > o.lat ? 1 : -1) : gapR > gapL ? 1 : -1; const closing = v - o.speed; if (closing > -1.5 || d < 10) { goal = o.lat + dir * 2.9 - base; if (d < 7 && closing > 2 && Math.abs(side) < 1.9) block = Math.max(block, clamp(closing / 9)); } }
      else if (Math.abs(d) <= 5.2 && Math.abs(side) < 2.9) goal = c.lat - Math.sign(side || 1) * (2.95 - Math.abs(side)) * 1.2 - base;
      else if (d < -4 && d > -16 && m.block > 0.5 && o.speed > v + 0.5 && Math.abs(side) < 5) goal += clamp(o.lat - c.lat, -1.8, 1.8) * m.block;
    }
    this.off = lerp(this.off, goal, damp(2.4, dt));
    // where to look
    const look = 7 + v * 0.42; let tx: number, tz: number, vt: number;
    const toIn = mod(T.sIn - c.s, main.n) * st; if (toIn < 90 && toIn > 70 && !c.onShort) this.short = this.r() < m.risk * 0.09 * (1 + this.level * 0.3);
    if (c.onShort || (this.short && toIn < 60)) { const sh = T.short, su = c.onShort ? c.u + look / sh.step : (look - toIn) / sh.step; const p = su > sh.n - 2 ? main.at(T.sOut + (su - sh.n + 2), 0) : su < 0 ? main.at(T.sIn + su * (sh.step / st), clamp(main.near(sh.x[0], sh.z[0], T.sIn).lat, -hw, hw)) : sh.at(su, 0); tx = p.x; tz = p.z; let k = 0; const cu = Math.max(0, c.onShort ? c.u : 0); for (let i = 0; i < 16; i++) k = Math.max(k, Math.abs(sh.k[Math.min(sh.n - 1, Math.floor(cu + i))])); vt = Math.sqrt(20 / Math.max(k, 1e-4)) * 0.92; if (c.onShort && c.u > sh.n - 6) this.short = false; }
    else {
      const wob = Math.sin(this.t * 0.7 + this.seed) * m.line * 0.35, lu = c.u + look / st, lat = clamp(main.val(T.line.lat, lu) + this.off + wob + slip * this.err * 1.6, -main.val(main.hw, lu) + 1.5, main.val(main.hw, lu) - 1.5), p = main.at(lu, lat); tx = p.x; tz = p.z;
      const g = Math.sqrt((c.spec.grip * (1 + c.tune.tyres * 0.025)) / 26); vt = 1e9; for (let i = 0; i < 5; i++) vt = Math.min(vt, main.val(T.line.v, c.u + (2 + i * v * 0.09) / st) * g + i * 1.4); vt *= lv.pace * m.pace * (0.965 + 0.05 * m.brave) * (slip ? 1.07 : 1);
    }
    const e = wrapPi(Math.atan2(tx - c.x, tz - c.z) - c.h); inp.steer = clamp(-e * (3.4 + v * 0.03), -1, 1);
    const dv = vt - v; inp.gas = dv > -0.8 ? 1 : 0; inp.brake = dv < -1.6 ? clamp(-dv / 7) : 0; if (block) { inp.gas = 0; inp.brake = Math.max(inp.brake, block * 0.6); } if (Math.abs(e) > 0.6 && v > 16) { inp.gas = 0.2; inp.brake = Math.max(inp.brake, 0.35); }
    // nitro on the way out of corners and on straights
    const free = main.val(T.line.v, c.u + (v * 1.3) / st) > c.top * 0.95; inp.nitro = !c.onShort && free && Math.abs(e) < 0.12 && v < c.top * 1.12 && (inp.nitro ? c.nitro > 0.02 : c.nitro > 1.05 - m.nitro * 0.6); if (!c.drift && Math.abs(c.steer) > 0.35 && v > 20) c.nitro = Math.min(1, c.nitro + dt * 0.045 * (1 + this.level * 0.4)); inp.hand = false;
  }
}
