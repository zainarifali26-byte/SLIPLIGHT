import { clamp, damp, mod, rng } from "../core/math.ts";
import { buildTrack, type Track } from "../track/tracks.ts";
import { Car, BASE, CARS, collide, noInput, type Assist, type Input, type Tune } from "./car.ts";
import { Driver, LEVELS, MINDS } from "./ai.ts";

export type Mode = "race" | "trial" | "drift" | "knockout";
export interface RaceOpts { track: string; reverse?: boolean; mode: Mode; laps?: number; level: number; rivals: number; seed?: number; players: { car: string; tune?: Tune; name: string; color?: number; assist?: Assist; infinite?: boolean; topMul?: number }[]; auto?: boolean; rubber?: boolean; driftTime?: number }
export const RIVALS: [string, string][] = [["Ines Corral", "surgeon"], ["Dag Holm", "bully"], ["Mika Tran", "hunter"], ["Rosa Quill", "gambler"], ["Oskar Brandt", "wall"], ["Lena Voss", "hunter"], ["Tomo Arai", "surgeon"]];
export interface Item { k: "pad" | "can" | "coin"; u: number; lat: number; x: number; y: number; z: number; t: number }
export interface Ev { type: string; car?: Car; n?: number }
export class Race {
  track: Track; opt: RaceOpts; cars: Car[] = []; drivers: (Driver | null)[] = []; inputs: Input[] = []; laps: number; t = 0; count = 3.6; state: "grid" | "run" | "over" = "grid";
  lapStart: number[] = []; lapNo: number[] = []; best: number[] = []; times: number[][] = []; finish: number[] = []; order: Car[] = []; out: boolean[] = []; events: Ev[] = []; wrong: number[] = []; score: number[] = []; chain: number[] = []; mult: number[] = []; chainT: number[] = []; passes: number[] = []; knockT = 0; lastPos: number[] = []; driftLeft = 0; items: Item[] = []; assist: (Assist | undefined)[] = [];
  constructor(o: RaceOpts) {
    this.opt = o; this.track = buildTrack(o.track, o.reverse); this.laps = o.mode === "trial" ? 999 : o.mode === "drift" ? 999 : (o.laps ?? this.track.def.laps); const r = rng(o.seed ?? 1), P = o.players.length, n = P + o.rivals, solo = o.mode === "trial" || o.mode === "drift";
    this.driftLeft = o.driftTime ?? 90; const base = CARS.find((c) => c.id === o.players[0].car);
    for (let i = 0; i < n; i++) {
      const me = i < P ? o.players[i] : null; let spec = me ? CARS.find((c) => c.id === me.car) : BASE[Math.floor(r() * BASE.length)];
      // rivals drive different cars, but never one that is far quicker or slower than yours
      if (!me) spec = { ...spec, top: base.top + (spec.top - base.top) * 0.16, acc: base.acc + (spec.acc - base.acc) * 0.3, grip: base.grip + (spec.grip - base.grip) * 0.25 };
      const tn = o.players[0].tune, car = new Car(spec, this.track, me?.tune ?? (tn ? { engine: tn.engine * 0.8, tyres: tn.tyres * 0.8, nitro: tn.nitro * 0.8 } : undefined)); car.id = i; car.human = !!me && !o.auto; car.name = me ? me.name : RIVALS[(i - P) % RIVALS.length][0]; car.color = me?.color ?? i; car.infinite = !!me?.infinite; car.topMul = me?.topMul ?? 1; if (!me) car.topMul = LEVELS[o.level].top;
      const slot = solo ? 0 : me ? n - P + i - (P === 1 && n > 4 ? 1 : 0) : i - P >= n - 2 && P === 1 && n > 4 ? n - 1 : i - P; const row = Math.floor(slot / 2), sd = slot % 2 ? 1 : -1; car.place(this.track.main.n - (12 + row * 10 + (slot % 2) * 5) / this.track.main.step, sd * 3); car.prog = -(this.track.main.n - car.u); this.cars.push(car);
      this.drivers.push(me && !o.auto ? null : new Driver(car, MINDS[RIVALS[(i - P + 7) % 7][1]], o.level, r)); this.inputs.push(noInput()); this.lapStart.push(0); this.lapNo.push(0); this.best.push(Infinity); this.times.push([]); this.finish.push(0); this.out.push(false); this.wrong.push(0); this.score.push(0); this.chain.push(0); this.mult.push(1); this.chainT.push(0); this.passes.push(0); this.assist.push(me?.assist);
    }
    if (o.mode !== "trial") this.scatter(o.mode === "drift");
    if (o.mode === "knockout") { this.laps = 999; this.knockT = 28; } this.sort(); this.lastPos = this.cars.map((c) => this.order.indexOf(c));
  }
  /** Speed strips on straights, nitro cans after corners, coins on the racing line. */
  private scatter(drift: boolean) {
    const p = this.track.main, n = p.n, st = p.step, calm = (u: number, back: number, ahead: number, k: number) => { for (let i = -back; i <= ahead; i += 2) if (Math.abs(p.k[p.i(u + i)]) > k) return false; return true; }, put = (k: Item["k"], u: number, lat: number) => { const a = p.at(u, lat); this.items.push({ k, u: p.i(u), lat, x: a.x, y: a.y, z: a.z, t: 0 }); }, far = (u: number, m: number) => this.items.every((i) => { const d = Math.abs(i.u - p.i(u)); return Math.min(d, n - d) * st > m; }), r = rng(this.track.def.seed + 5);
    if (!drift) for (let u = 60 / st, c = 0; u < n - 90 / st && c < 6; u += 4) if (calm(u, 6, Math.round(105 / st), 0.0042) && far(u, 210)) { put("pad", u, (c % 2 ? 1 : -1) * p.val(p.hw, u) * 0.42); c++; }
    for (let u = 110 / st, c = 0; u < n - 60 / st && c < 7; u += 5) if (calm(u, 4, 14, 0.012) && far(u, 95)) { const w = p.val(p.hw, u); for (const s of [-0.6, 0, 0.6]) put("can", u, s * w); c++; u += 60 / st; }
    for (let u = 50 / st, c = 0; u < n - 40 / st && c < 9; u += 6) if (far(u, 45)) { const w = p.val(p.hw, u), a = (r() - 0.5) * w, b = (r() - 0.5) * w; for (let i = 0; i < 5; i++) put("coin", u + (i * 6) / st, a + ((b - a) * i) / 4); c++; u += 30 / st; }
  }
  private pick(c: Car) { if (c.path !== this.track.main || c.air || c.done) return; const n = this.track.main.n, st = this.track.main.step; for (const i of this.items) { if (i.t > 0) continue; let d = Math.abs(i.u - c.u); d = Math.min(d, n - d) * st; const pad = i.k === "pad"; if (d > (pad ? 3.6 : 1.9) || Math.abs(i.lat - c.lat) > (pad ? 1.9 : 1.75)) continue; if (pad) { if (c.surge < 0.5) this.events.push({ type: "pad", car: c }); c.surge = 1.15; } else if (i.k === "can") { if (!c.human && c.nitro > 0.8) continue; i.t = 11; c.nitro = Math.min(1, c.nitro + 0.34); this.events.push({ type: "can", car: c }); } else if (c.human) { i.t = 25; this.events.push({ type: "coin", car: c }); } } }
  sort() { this.order = [...this.cars].sort((a, b) => (this.out[a.id] ? 1 : 0) - (this.out[b.id] ? 1 : 0) || (this.finish[a.id] || 1e9) - (this.finish[b.id] || 1e9) || b.prog - a.prog); }
  pos(c: Car) { return this.order.indexOf(c) + 1; }
  step(dt: number) {
    const N = this.track.main.n; this.events.length = 0;
    if (this.state === "grid") { const a = Math.ceil(this.count); this.count -= dt; if (Math.ceil(this.count) !== a && a <= 4 && a > 1) this.events.push({ type: "light", n: 4 - a + 1 }); for (const c of this.cars) { c.snap(); c.rpm += ((this.inputs[c.id].gas ? 0.75 + Math.sin(this.count * 21) * 0.12 : 0.16) - c.rpm) * damp(7, dt); } if (this.count <= 0) { this.state = "run"; this.events.push({ type: "go" }); for (const c of this.cars) if (this.inputs[c.id].gas > 0 && c.human) c.nitro = Math.min(1, c.nitro + 0.1); } return; }
    this.t += dt; for (const i of this.items) if (i.t > 0) i.t -= dt; const lead = Math.max(...this.cars.filter((c) => c.human && !this.out[c.id]).map((c) => c.prog), -1e9);
    for (const c of this.cars) {
      const i = c.id, inp = this.inputs[i]; if (this.out[i]) { c.snap(); c.vx *= 0.96; c.vz *= 0.96; continue; }
      if (this.drivers[i]) { this.drivers[i].think(dt, this.cars.filter((o) => !this.out[o.id]), inp); if (this.opt.rubber !== false && lead > -1e8 && !c.human) { const gap = (c.prog - lead) * this.track.main.step; c.handicap = 1 - clamp(gap / 260, -0.03, 0.035); } }
      if (c.done) { inp.nitro = false; inp.hand = false; c.handicap = 0.8; }
      // slipstream
      let sl = 0; for (const o of this.cars) if (o !== c && !this.out[o.id]) { const dx = o.x - c.x, dz = o.z - c.z, f = dx * Math.sin(c.h) + dz * Math.cos(c.h), s = Math.abs(-dx * Math.cos(c.h) + dz * Math.sin(c.h)); if (f > 4 && f < 32 && s < 2.4 && o.speed > 25) sl = Math.max(sl, 1 - f / 40); } c.slip += ((sl > 0 ? 1 : 0) * sl - c.slip) * damp(2.2, dt); if (c.slip > 0.35) c.nitro = Math.min(1, c.nitro + dt * 0.04);
      if (this.items.length) this.pick(c); const was = c.drift, ws = c.driftScore, wr = c.resets, wasShift = c.gear; c.step(dt, inp, this.assist[i]); if (c.resets !== wr) this.events.push({ type: "reset", car: c }); if (c.gear > wasShift) this.events.push({ type: "shift", car: c });
      if (was && !c.drift && ws > 25) { this.events.push({ type: "drift", car: c, n: Math.round(ws) }); }
      this.drift(i, dt);
      // wrong way
      const p = c.path, d = c.vx * p.val(p.tx, c.u) + c.vz * p.val(p.tz, c.u); this.wrong[i] = d < -4 ? this.wrong[i] + dt : 0;
      const lap = Math.floor(c.prog / N); if (lap > this.lapNo[i] - 1 && lap >= 1 && lap > this.times[i].length) { const tm = this.t - this.lapStart[i]; this.lapStart[i] = this.t; this.times[i].push(tm); const rec = tm < this.best[i]; if (rec) this.best[i] = tm; this.lapNo[i] = lap; this.events.push({ type: "lap", car: c, n: tm }); if (lap === this.laps - 1) this.events.push({ type: "last", car: c });
        if (lap >= this.laps && !this.finish[i]) { this.finish[i] = this.t; c.done = true; if (!this.drivers[i]) this.drivers[i] = new Driver(c, MINDS.surgeon, 1, rng(5)); this.events.push({ type: "finish", car: c }); } }
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) if (!this.out[i] && !this.out[j]) collide(this.cars[i], this.cars[j]);
    this.sort(); for (const c of this.cars) { const p = this.order.indexOf(c), i = c.id; if (p < this.lastPos[i] && this.t > 4 && !this.finish[i]) { this.passes[i] += this.lastPos[i] - p; this.events.push({ type: "pass", car: c, n: p + 1 }); } this.lastPos[i] = p; }
    if (this.opt.mode === "knockout" && this.state === "run") { this.knockT -= dt; if (this.knockT <= 0) { const live = this.order.filter((c) => !this.out[c.id]), l = live.at(-1); if (live.length > 1) { this.finish[l.id] = 0; this.out[l.id] = true; l.done = true; l.ghost = true; this.events.push({ type: "out", car: l, n: live.length }); (l as any).place_ = live.length; if (live.length === 2) { const w = live[0]; w.done = true; this.finish[w.id] = this.t; this.events.push({ type: "finish", car: w }); if (!this.drivers[w.id]) this.drivers[w.id] = new Driver(w, MINDS.surgeon, 1, rng(5)); this.state = "over"; } } this.knockT = 20; } }
    if (this.opt.mode === "drift") { this.driftLeft -= dt; if (this.driftLeft <= 0 && !this.finish[0]) { this.bank(0); this.finish[0] = this.t; this.cars[0].done = true; this.drivers[0] ??= new Driver(this.cars[0], MINDS.surgeon, 0, rng(5)); this.events.push({ type: "finish", car: this.cars[0] }); } }
  }
  /** Drift points: a chain grows while you keep sliding and is lost when you hit the wall. */
  private drift(i: number, dt: number) {
    const c = this.cars[i]; if (c.done) return; if (c.drift && !c.air) { this.chain[i] += dt * c.speed * c.beta * 5.2; this.chainT[i] = 1.6; this.mult[i] = Math.min(5, 1 + Math.floor(this.chain[i] / 420) * 0.5); } else if (this.chain[i] > 0) { this.chainT[i] -= dt; if (this.chainT[i] <= 0) this.bank(i); }
    if (c.hit > 0.32 && this.chain[i] > 0) { this.chain[i] = 0; this.mult[i] = 1; this.events.push({ type: "lost", car: c }); }
  }
  bank(i: number) { const p = Math.round(this.chain[i] * this.mult[i]); if (p > 30) { this.score[i] += p; this.events.push({ type: "bank", car: this.cars[i], n: p }); } this.chain[i] = 0; this.mult[i] = 1; }
}
