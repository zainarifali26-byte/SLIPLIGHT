import { approach, clamp, damp, lerp, mod, wrapPi } from "../core/math.ts";
import type { Track } from "../track/tracks.ts";
import type { Path } from "../track/path.ts";

export interface Spec { id: string; name: string; kind: string; price: number; top: number; acc: number; grip: number; drift: number; nitro: number; mass: number; gears: number; blurb: string; electric?: boolean; usd?: number }
export const CARS: Spec[] = [
  { id: "pico", name: "Pico GT", kind: "Street", price: 0, top: 63, acc: 15.5, grip: 26, drift: 1.0, nitro: 1.0, mass: 1.05, gears: 5, blurb: "Small, loud and honest. Forgives almost everything." },
  { id: "corsair", name: "Corsair 9", kind: "Rally", price: 9000, top: 65, acc: 17.5, grip: 27, drift: 1.18, nitro: 1.0, mass: 1.15, gears: 6, blurb: "Four driven wheels and a tall wing. Barely notices gravel." },
  { id: "brute", name: "Brute 71", kind: "Muscle", price: 16000, top: 69.5, acc: 18.5, grip: 24.5, drift: 1.25, nitro: 1.2, mass: 1.35, gears: 5, blurb: "Too much engine, not enough patience. Slides everywhere." },
  { id: "vireo", name: "Vireo S", kind: "Sport", price: 28000, top: 70.5, acc: 18, grip: 29.5, drift: 1.05, nitro: 1.05, mass: 1.1, gears: 7, blurb: "Long nose, quick hands. The one that makes corners easy." },
  { id: "halide", name: "Halide E", kind: "Electric", price: 45000, top: 71, acc: 23, grip: 28.5, drift: 0.95, nitro: 1.35, mass: 1.4, gears: 1, electric: true, blurb: "No gears, no waiting. Leaves every corner first." },
  { id: "seraph", name: "Seraph V12", kind: "Super", price: 78000, top: 77, acc: 21, grip: 31, drift: 1.0, nitro: 1.15, mass: 1.2, gears: 7, blurb: "Low, wide and very expensive to scratch." },
  { id: "kite", name: "Kite R", kind: "Track toy", price: 0, usd: 1, top: 67.5, acc: 21, grip: 31, drift: 1.12, nitro: 1.05, mass: 0.88, gears: 6, blurb: "Weighs almost nothing and turns before you ask it to." },
  { id: "oryx", name: "Oryx 62", kind: "Classic", price: 0, usd: 2, top: 71.5, acc: 19, grip: 27, drift: 1.28, nitro: 1.1, mass: 1.12, gears: 5, blurb: "A long bonnet, a round tail and wire wheels. Made for slow, wide slides." },
  { id: "marram", name: "Marram 4x", kind: "Off-road", price: 0, usd: 2, top: 66.5, acc: 20, grip: 28, drift: 1.2, nitro: 1.2, mass: 1.55, gears: 6, blurb: "Big tyres, tall seats and a row of lamps on the roof. Kerbs are a suggestion." },
  { id: "nocturne", name: "Nocturne GT", kind: "Grand tourer", price: 0, usd: 5, top: 75, acc: 20.5, grip: 29.5, drift: 1.08, nitro: 1.2, mass: 1.4, gears: 8, blurb: "Quiet, heavy and quick. Crosses a country before breakfast." },
  { id: "aphelion", name: "Aphelion", kind: "Hypercar", price: 0, usd: 5, top: 77.5, acc: 22.5, grip: 31, drift: 1.05, nitro: 1.25, mass: 1.15, gears: 7, blurb: "Shaped by air, with a ring of light for a tail." },
  { id: "perigee", name: "Perigee LM", kind: "Prototype", price: 0, usd: 10, top: 78, acc: 23, grip: 32.5, drift: 0.98, nitro: 1.3, mass: 0.98, gears: 7, blurb: "A long-distance racer with high wings over the wheels and a fin down its back." },
];
export const BASE = CARS.filter((c) => !c.usd);
export interface Input { steer: number; gas: number; brake: number; hand: boolean; nitro: boolean }
export const noInput = (): Input => ({ steer: 0, gas: 0, brake: 0, hand: false, nitro: false });
export interface Tune { engine: number; tyres: number; nitro: number }
export interface Assist { steer: boolean; brake: boolean }
export const CAR_R = 1.02, AXLE = 1.25;
const G = 24;

export class Car {
  spec: Spec; tune: Tune; track: Track; path: Path; onShort = false; name = ""; human = false; id = 0; color = 0;
  x = 0; y = 0; z = 0; h = 0; vx = 0; vz = 0; vy = 0; air = false; airT = 0; u = 0; lat = 0; steer = 0; yaw = 0;
  drift = 0; beta = 0; driftT = 0; driftScore = 0; driftOut = 0; nitro = 0.35; boosting = false; slip = 0; off = false; rough = false; rpm = 0.2; gear = 1; shift = 0;
  s = 0; prog = 0; hit = 0; hitSide = 0; land = 0; stuck = 0; ax = 0; ay = 0; braking = false; handicap = 1; infinite = false; ghost = false; done = false; topMul = 1; resets = 0; roll = 0; pitch = 0; clean = true; loose = 0; hidden_ = false; done_ = false; surge = 0;
  // previous state, used to draw between two physics steps
  px = 0; py = 0; pz = 0; ph = 0;
  constructor(spec: Spec, track: Track, tune: Tune = { engine: 0, tyres: 0, nitro: 0 }) { this.spec = spec; this.track = track; this.path = track.main; this.tune = tune; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get fwd() { return this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h); }
  get lap() { return Math.floor(this.prog / this.track.main.n); }
  get top() { return this.spec.top * (1 + this.tune.engine * 0.012) * this.topMul; }
  place(u: number, lat: number, rolling = 0) {
    const p = this.track.main, a = p.at(u, lat); this.path = p; this.onShort = false; this.x = a.x; this.y = a.y; this.z = a.z; this.h = Math.atan2(a.tx, a.tz); this.vx = a.tx * rolling; this.vz = a.tz * rolling; this.vy = 0; this.air = false; this.drift = 0; this.beta = 0; this.yaw = 0; this.u = p.i(u); this.lat = lat; this.s = this.u; this.stuck = 0; this.steer = 0; this.snap();
  }
  snap() { this.px = this.x; this.py = this.y; this.pz = this.z; this.ph = this.h; }
  /** Put the car back on the road, facing the right way. */
  recover() { const keep = this.prog, u = this.onShort ? this.track.sIn : this.u, lost = this.onShort ? mod(this.s - u + this.track.main.n / 2, this.track.main.n) - this.track.main.n / 2 : 0; this.place(u, clamp(this.onShort ? 0 : this.lat, -3, 3), 14); this.prog = keep - Math.max(0, lost); this.resets++; }
  step(dt: number, inp: Input, assist?: Assist) {
    this.snap(); const T = this.track, sp = this.spec, main = T.main;
    if (this.onShort && T.def) this.rough = true; else this.rough = false;
    let fx = Math.sin(this.h), fz = Math.cos(this.h), vf = this.vx * fx + this.vz * fz, vl = -this.vx * fz + this.vz * fx; const V0 = Math.hypot(this.vx, this.vz);
    let gas = clamp(inp.gas), brake = clamp(inp.brake), steerIn = clamp(inp.steer, -1, 1);
    if (assist?.brake && !inp.hand && vf > 20) { const look = this.path === main ? T.line.v[Math.floor(main.i(this.u + (vf * 0.55) / main.step))] : 60; if (vf > look * 1.12) { gas = 0; brake = Math.max(brake, clamp((vf - look * 1.12) / 8)); } }
    if (assist?.steer && this.path === main && Math.abs(steerIn) < 0.6 && !this.drift) { const a = main.at(this.u + (10 + vf * 0.5) / main.step, clamp(this.lat, -main.hw[0] * 0.6, main.hw[0] * 0.6)), e = wrapPi(Math.atan2(a.x - this.x, a.z - this.z) - this.h); steerIn = clamp(steerIn - e * 1.5 * (1 - Math.abs(steerIn)), -1, 1); }
    this.steer = approach(this.steer, steerIn, dt * (Math.abs(steerIn) < Math.abs(this.steer) ? 9 : 6.2));
    const tyre = sp.grip * (1 + this.tune.tyres * 0.025), rally = sp.id === "corsair" ? 0.5 : 1;
    const loose = (this.off ? 0.42 : 0) + (this.rough ? 0.14 : 0), grip = tyre * (1 - loose * rally) * (T.def.wet ? 0.97 : 1);
    // engine, nitro, slipstream
    this.boosting = inp.nitro && this.nitro > 0.01 && gas >= 0 && vf > 4 && !this.done; if (this.boosting && !this.infinite) this.nitro = Math.max(0, this.nitro - dt / (2.7 * sp.nitro * (1 + this.tune.nitro * 0.1)));
    if (this.infinite) this.nitro = 1;
    let top = this.top * this.handicap * (1 + 0.045 * this.slip) * (this.boosting ? 1.17 : 1) * (this.surge > 0 ? 1.12 : 1); this.surge = Math.max(0, this.surge - dt); if (this.off) top *= 1 - 0.46 * rally; if (this.rough) top *= lerp(T.def.rough, 1, rally === 1 ? 0 : 0.35);
    this.braking = brake > 0.05 && vf > 1;
    if (!this.air) {
      let a = 0; const acc = sp.acc * (1 + this.tune.engine * 0.03) + (this.boosting ? 15 : 0) + (this.surge > 0 ? 24 : 0);
      if (vf < top) a += (this.boosting || this.surge > 0 ? Math.max(gas, 1) : gas) * acc * (1 - Math.pow(Math.max(0, vf) / top, 2.1)) * (this.shift > 0 ? 0.45 : 1); else a -= (vf - top) * (this.off || this.rough ? 1.5 : 0.7);
      a -= vf * 0.012 + (gas < 0.05 ? Math.sign(vf) * Math.min(Math.abs(vf) * 2, 3.2) : 0);
      if (brake > 0) a -= vf > 0.6 ? brake * 33 * (1 - loose * 0.5) : vf > -13 ? brake * 11 : 0;
      if (inp.hand && !this.drift && vf > 1) a -= 9; a -= G * 0.42 * clamp(this.path.val(this.path.ty, this.u) * (fx * this.path.val(this.path.tx, this.u) + fz * this.path.val(this.path.tz, this.u)), -0.3, 0.3);
      vf += a * dt; this.ay = lerp(this.ay, a, damp(9, dt));
    }
    // drifting: speed keeps its own direction while the body points into the corner
    const V = Math.hypot(vf, vl);
    if (!this.drift && !this.air && inp.hand && vf > 15 && Math.abs(this.steer) > 0.22) { this.drift = Math.sign(this.steer); this.driftT = 0; this.driftOut = 0; this.driftScore = 0; }
    if (this.drift && !this.air) {
      this.driftT += dt; const d = this.drift, into = this.steer * d; let hv = Math.atan2(this.vx, this.vz); if (V0 < 1) hv = this.h;
      const own = ((tyre * 1.06 * sp.drift ** 0.35) / Math.max(V, 14)) * (0.2 + 0.72 * into) * (1 - loose * 0.4);
      // the slide leans on the road: in a corner of the same direction the car follows the curve, the player decides how tight
      const bend = this.path.val(this.path.k, this.u + (V * 0.18) / this.path.step) * d, half = this.path.val(this.path.hw, this.u), near = clamp((this.lat * d) / half, -1, 1.1),
        w = bend > 0.002 ? lerp(own, V * bend * (1.0 + 0.42 * into), 0.6) * (near > 0.35 && into > 0 ? 1 - (near - 0.35) * 0.62 : near < -0.45 && into >= 0 ? 1 - (near + 0.45) * 0.5 : 1) : own; hv -= d * w * dt;
      const want = (0.34 + 0.27 * into + (inp.hand ? 0.12 : 0)) * sp.drift; this.beta = lerp(this.beta, clamp(want, 0.06, 0.85), damp(5.5, dt)); const nh = hv - d * this.beta; this.yaw = wrapPi(nh - this.h) / dt; this.h += wrapPi(nh - this.h) * damp(13, dt);
      let nv = Math.max(0, V + (vf - (V0 * Math.cos(wrapPi(Math.atan2(this.vx, this.vz) - this.h) || 0))) * 0.0); nv = V - this.beta * (2.2 + (inp.hand ? 2.4 : 0)) * dt * (V / 40); this.vx = Math.sin(hv) * nv; this.vz = Math.cos(hv) * nv;
      if (!this.done) { this.nitro = Math.min(1, this.nitro + dt * this.beta * 0.42 * (V / 45) * sp.nitro); this.driftScore += dt * V * this.beta * 3.4; }
      const quit = gas < 0.1 ? 1 : into < -0.25 ? (bend > 0.002 ? 0.24 : 0.7) : bend < 0.0015 && into < 0.3 ? 0.55 : !inp.hand && Math.abs(this.steer) < 0.12 ? 0.3 : 0; this.driftOut = quit ? this.driftOut + dt * quit : 0; if (this.driftOut > 0.16 || V < 11 || brake > 0.5) { this.drift = 0; this.loose = 0.4; }
      this.ax = lerp(this.ax, d * w * V, damp(8, dt));
    } else {
      this.beta *= 1 - damp(6, dt); this.loose = Math.max(0, this.loose - dt);
      if (!this.air) {
        const lowV = clamp(Math.abs(vf) / 7), max = Math.min(1.9, grip / Math.max(Math.abs(vf), 9)) * lowV * Math.sign(vf || 1), soft = brake > 0.4 ? 0.86 : 1; this.yaw = lerp(this.yaw, this.steer * max * soft, damp(11, dt));
        this.h -= this.yaw * dt; if (this.loose > 0 && vf > 8) this.h += wrapPi(Math.atan2(this.vx, this.vz) - this.h) * damp(8, dt); fx = Math.sin(this.h); fz = Math.cos(this.h); const k = (this.loose > 0 ? 4.2 : 10) * (1 - loose * 0.6), ovl = vl; vl = -(this.vx * fz) + this.vz * fx; vl *= 1 - damp(k, dt); void ovl;
        const oldV = Math.hypot(this.vx * fx + this.vz * fz, -this.vx * fz + this.vz * fx), nf = this.vx * fx + this.vz * fz + (vf - (this.vx * Math.sin(this.ph) + this.vz * Math.cos(this.ph))); let sf = nf; const nv = Math.hypot(nf, vl), lost = oldV - nv; if (lost > 0 && nf > 5) sf += lost * 0.55;
        this.vx = fx * sf - fz * vl; this.vz = fz * sf + fx * vl; this.ax = lerp(this.ax, this.yaw * sf, damp(8, dt));
      } else { this.h -= this.steer * 0.5 * dt; }
    }
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.follow(dt); this.engine(dt, gas);
    // stuck for three seconds: back on the road
    if (gas > 0.3 && this.speed < 3 && !this.air) { this.stuck += dt; if (this.stuck > 3) this.recover(); } else this.stuck = Math.max(0, this.stuck - dt * 2);
    this.hit *= 1 - damp(6, dt); this.land *= 1 - damp(7, dt);
  }
  private follow(dt: number) {
    const T = this.track, main = T.main; let p = this.path, q = p.near(this.x, this.z, this.u); const other = p === main ? T.short : main;
    const lim = () => p.val(p.hw, q.u) + p.verge - CAR_R;
    if (Math.abs(q.lat) > lim() - 0.3 || (p === T.short && (q.u < 2 || q.u > p.n - 3))) { const o = other.near(this.x, this.z, other === main ? -1 : -1), inside = Math.abs(o.lat) < other.val(other.hw, o.u) + other.verge - CAR_R && (other === main || (o.u > 0.5 && o.u < other.n - 1.5)); if (inside) { p = this.path = other; q = o; this.onShort = other !== main; } }
    const L = lim(); let tx = p.val(p.tx, q.u), tz = p.val(p.tz, q.u); const rx = -tz, rz = tx;
    if (Math.abs(q.lat) > L) {
      const sd = Math.sign(q.lat), over = Math.abs(q.lat) - L; this.x -= rx * sd * over; this.z -= rz * sd * over; q.lat = sd * L; const vn = (this.vx * rx + this.vz * rz) * sd;
      if (vn > 0) { const vt = this.vx * tx + this.vz * tz, keep = 1 - clamp(vn * 0.011 + 0.0035, 0, 0.4); this.vx = tx * vt * keep - rx * sd * vn * 0.22; this.vz = tz * vt * keep - rz * sd * vn * 0.22; if (vn > 1.5) { this.hit = Math.max(this.hit, clamp(vn / 16)); this.hitSide = sd; this.clean = false; if (vn > 7) this.drift = 0; } const e = wrapPi(Math.atan2(tx, tz) - this.h); if (Math.abs(e) < 1.4) this.h += e * clamp(vn * 0.045, 0, 0.35); }
    }
    this.u = q.u; this.lat = q.lat; this.off = Math.abs(q.lat) > p.val(p.hw, q.u) + 0.35;
    // progress along the main road, also while on the shortcut
    let s = q.u; if (p !== main) { const span = mod(T.sOut - T.sIn, main.n); s = main.i(T.sIn + (q.u / (p.n - 1)) * span); }
    let ds = s - this.s; if (ds > main.n / 2) ds -= main.n; if (ds < -main.n / 2) ds += main.n; if (Math.abs(ds) < 70) this.prog += ds; else if (p === main && ds < 0) this.prog += ds; this.s = s;
    const g = p.ground(q.u, q.lat), climb = p.val(p.ty, q.u) * (this.vx * tx + this.vz * tz);
    if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; this.airT += dt; if (this.y <= g) { this.y = g; this.land = clamp(-(this.vy - climb) / 14, 0, 1); this.air = false; this.airT = 0; this.vy = climb; } }
    else { const free = this.y + (this.vy - G * dt) * dt; if (free > g + (this.speed > 18 ? 0.06 : 0.5)) { this.air = true; this.airT = 0; this.vy -= G * dt; this.y += this.vy * dt; } else { this.y = g; this.vy = climb; } }
  }
  private engine(dt: number, gas: number) {
    const n = this.spec.gears, r = clamp(Math.abs(this.fwd) / this.top, 0, 1.15); this.shift = Math.max(0, this.shift - dt);
    if (n === 1) { this.gear = 1; this.rpm = lerp(this.rpm, 0.08 + r * 0.92, damp(12, dt)); return; }
    const lo = (g: number) => Math.pow((g - 1) / n, 0.86), hi = lo(this.gear + 1), l = lo(this.gear); if (r > hi - 0.004 && this.gear < n && this.shift <= 0) { this.gear++; this.shift = 0.13; } else if (this.gear > 1 && r < l - 0.05) { this.gear--; this.shift = 0.06; }
    const a = lo(this.gear), t = clamp((r - a * 0.55) / (lo(this.gear + 1) - a * 0.55), 0.14, 1.05); this.rpm = lerp(this.rpm, (this.air ? 1 : t) * (0.86 + 0.14 * gas), damp(this.shift > 0 ? 22 : 11, dt));
  }
}
/** Cars touch as two circles each (front and rear). */
export function collide(a: Car, b: Car) {
  const dx0 = b.x - a.x, dz0 = b.z - a.z; if (dx0 * dx0 + dz0 * dz0 > 26 || Math.abs(a.y - b.y) > 1.6 || a.ghost || b.ghost) return;
  for (const i of [AXLE, -AXLE]) for (const j of [AXLE, -AXLE]) {
    const ox = Math.sin(a.h) * i, oz = Math.cos(a.h) * i, qx = Math.sin(b.h) * j, qz = Math.cos(b.h) * j, dx = b.x + qx - a.x - ox, dz = b.z + qz - a.z - oz, d = Math.hypot(dx, dz) || 0.01, o = CAR_R * 2 - d; if (o <= 0) continue;
    const nx = dx / d, nz = dz / d, ma = a.spec.mass, mb = b.spec.mass, wa = mb / (ma + mb), wb = 1 - wa; a.x -= nx * o * wa; a.z -= nz * o * wa; b.x += nx * o * wb; b.z += nz * o * wb;
    const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rv <= 0) continue; const J = rv * 0.72; a.vx -= nx * J * wa; a.vz -= nz * J * wa; b.vx += nx * J * wb; b.vz += nz * J * wb;
    const f = clamp(rv / 15); if (f > 0.06) { a.hit = Math.max(a.hit, f); b.hit = Math.max(b.hit, f); a.hitSide = Math.sign(-nx * Math.cos(a.h) + nz * Math.sin(a.h)); b.hitSide = -Math.sign(-nx * Math.cos(b.h) + nz * Math.sin(b.h)); if (f > 0.25) { a.clean = false; b.clean = false; } }
  }
}
