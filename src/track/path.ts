import { clamp, lerp, mod } from "../core/math.ts";

export interface PathOpts { closed: boolean; width: number; verge: number; step?: number; bank?: number; jumps?: { at: number; h: number; len: number }[]; narrow?: { from: number; to: number; w: number }[] }

/** A road: a smooth curve sampled every ~3 m, with heading, banking, width and curvature at every sample. */
export class Path {
  n = 0; step = 3; len = 0; closed: boolean; verge: number;
  x: Float32Array; y: Float32Array; z: Float32Array; tx: Float32Array; tz: Float32Array; ty: Float32Array; k: Float32Array; bank: Float32Array; hw: Float32Array;
  constructor(pts: number[][], o: PathOpts) {
    this.closed = o.closed; this.verge = o.verge;
    const P = pts.length, segs = o.closed ? P : P - 1, raw: number[][] = [], at = (i: number) => (o.closed ? pts[mod(i, P)] : pts[clamp(i, 0, P - 1)]);
    for (let i = 0; i < segs; i++) for (let j = 0; j < 60; j++) {
      const t = j / 60, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      raw.push([0, 1, 2].map((q) => { const p0 = a[q] ?? 0, p1 = b[q] ?? 0, p2 = c[q] ?? 0, p3 = d[q] ?? 0; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); }));
    }
    raw.push([...(o.closed ? raw[0] : at(P - 1)).slice(0, 3)]); if (raw.at(-1).length < 3) raw.at(-1).push(0);
    const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    this.len = cum.at(-1); const n = (this.n = Math.round(this.len / (o.step ?? 3)) + (o.closed ? 0 : 1)); this.step = this.len / (o.closed ? n : n - 1);
    const F = () => new Float32Array(n); this.x = F(); this.y = F(); this.z = F(); this.tx = F(); this.tz = F(); this.ty = F(); this.k = F(); this.bank = F(); this.hw = F();
    for (let i = 0, j = 0; i < n; i++) { const s = Math.min(i * this.step, this.len - 1e-4); while (cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1); this.x[i] = lerp(raw[j][0], raw[j + 1][0], t); this.z[i] = lerp(raw[j][1], raw[j + 1][1], t); this.y[i] = lerp(raw[j][2], raw[j + 1][2], t); }
    this.blur(this.y, 6);
    for (const w of o.narrow ?? []) for (let i = 0; i < n; i++) { const f = i / n; if (f >= w.from && f <= w.to) this.hw[i] = w.w - o.width; }
    for (let i = 0; i < n; i++) this.hw[i] += o.width; this.blur(this.hw, 10);
    const I = (i: number) => (o.closed ? mod(i, n) : clamp(i, 0, n - 1)), h = F();
    for (let i = 0; i < n; i++) { const a = I(i - 1), b = I(i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; h[i] = Math.atan2(dx, dz); }
    for (let i = 0; i < n; i++) { let d = h[I(i + 1)] - h[I(i - 1)]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.k[i] = -d / (2 * this.step); }
    this.blur(this.k, 3); this.bank.set(this.k); this.blur(this.bank, 14); for (let i = 0; i < n; i++) this.bank[i] = clamp(this.bank[i] * (o.bank ?? 6), -0.11, 0.11);
    for (const j of o.jumps ?? []) { const c = Math.round(j.at * n), m = Math.round(j.len / this.step); for (let i = 0; i <= m; i++) { const t = i / m; this.y[I(c + i)] += j.h * (0.35 * t + 0.65 * t * t); } }
    for (let i = 0; i < n; i++) this.ty[i] = (this.y[I(i + 1)] - this.y[I(i - 1)]) / (2 * this.step);
    for (const j of o.jumps ?? []) { const l = Math.round(j.at * n) + Math.round(j.len / this.step); this.ty[I(l)] = (this.y[I(l)] - this.y[I(l - 1)]) / this.step; this.ty[I(l - 1)] = (this.y[I(l - 1)] - this.y[I(l - 2)]) / this.step; this.ty[I(l + 1)] = (this.y[I(l + 2)] - this.y[I(l + 1)]) / this.step; }
  }
  private blur(a: Float32Array, times: number) { const n = this.n; for (let q = 0; q < times; q++) { const b = a.slice(); for (let i = 0; i < n; i++) { const p = this.closed ? mod(i - 1, n) : Math.max(0, i - 1), r = this.closed ? (i + 1) % n : Math.min(n - 1, i + 1); a[i] = (b[p] + 2 * b[i] + b[r]) / 4; } } }
  i(u: number) { return this.closed ? mod(u, this.n) : clamp(u, 0, this.n - 1); }
  val(a: Float32Array, u: number) { u = this.i(u); const i = Math.floor(u), j = this.closed ? (i + 1) % this.n : Math.min(this.n - 1, i + 1); return lerp(a[i], a[j], u - i); }
  /** World position of a point `lat` metres right of the middle. */
  at(u: number, lat = 0) { const tx = this.val(this.tx, u), tz = this.val(this.tz, u); return { x: this.val(this.x, u) - tz * lat, y: this.val(this.y, u) - this.val(this.bank, u) * lat, z: this.val(this.z, u) + tx * lat, tx, tz }; }
  ground(u: number, lat: number) { return this.val(this.y, u) - this.val(this.bank, u) * lat; }
  /** Nearest place on the road. With a hint only the neighbourhood is searched. */
  near(x: number, z: number, hint = -1): { u: number; lat: number; d: number } {
    let bi = 0, bd = 1e12; const test = (i: number) => { const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } };
    if (hint < 0) { for (let i = 0; i < this.n; i += 4) test(i); hint = bi; bd = 1e12; }
    const h = Math.round(hint); for (let q = -6; q <= 6; q++) { const i = h + q; if (this.closed) test(mod(i, this.n)); else if (i >= 0 && i < this.n) test(i); }
    const dx = x - this.x[bi], dz = z - this.z[bi], along = dx * this.tx[bi] + dz * this.tz[bi], u = this.i(bi + clamp(along / this.step, -1, 1));
    const cx = this.val(this.x, u), cz = this.val(this.z, u), tx = this.val(this.tx, u), tz = this.val(this.tz, u);
    return { u, lat: -(x - cx) * tz + (z - cz) * tx, d: Math.sqrt(bd) };
  }
}

export interface Line { lat: Float32Array; v: Float32Array }
/** Racing line: the smoothest way through the road, then the speed every corner allows. */
export function racingLine(p: Path, aLat = 26, brake = 24): Line {
  const n = p.n, lat = new Float32Array(n), skip = 4;
  for (let pass = 0; pass < 700; pass++) for (let i = pass % 2; i < n; i += 1) {
    const a = mod(i - skip, n), b = mod(i + skip, n), ax = p.x[a] - p.tz[a] * lat[a], az = p.z[a] + p.tx[a] * lat[a], bx = p.x[b] - p.tz[b] * lat[b], bz = p.z[b] + p.tx[b] * lat[b];
    const mx = (ax + bx) / 2 - p.x[i], mz = (az + bz) / 2 - p.z[i], want = -mx * p.tz[i] + mz * p.tx[i], lim = p.hw[i] - 1.9; lat[i] = clamp(lat[i] + (want - lat[i]) * 0.9, -lim, lim);
  }
  const v = new Float32Array(n), q = 5;
  for (let i = 0; i < n; i++) { const g = (j: number) => { j = mod(j, n); return [p.x[j] - p.tz[j] * lat[j], p.z[j] + p.tx[j] * lat[j]]; }, a = g(i - q), b = g(i), c = g(i + q); let d = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]); d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); const k = d / Math.hypot(c[0] - b[0], c[1] - b[1]); v[i] = Math.min(130, Math.sqrt(aLat / Math.max(k, 1e-4))); }
  for (let r = 0; r < 2; r++) for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * brake * p.step));
  return { lat, v };
}
