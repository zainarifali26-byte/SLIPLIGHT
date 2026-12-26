import { clamp, fbm, lerp, rng, smooth } from "../core/math.ts";

// Port Solano: the open city. Only numbers here: streets, buildings, ramps, hills and water. The pictures are made in view/town.ts.
export const ROADS = [-420, -300, -180, -60, 60, 180, 300, 420], HALF = 8, WALK = 4, SEA = -1.6;
export const LAND = { x0: -570, x1: 640, z0: -930, z1: 800 };
export const RUNWAY = { x0: -400, x1: 540, z: 660, w: 24 };
export interface Box { x0: number; x1: number; z0: number; z1: number; y: number; h: number; kind: "tower" | "mid" | "low" | "deck" | "hall" | "crate" | "wall"; c: number }
export interface Ramp { x0: number; x1: number; z0: number; z1: number; ax: "x" | "z"; a: number; b: number; look: "steel" | "wood" }
export interface Spot { id: string; name: string; x: number; z: number; h: number; y?: number }
export interface Ground { y: number; gx: number; gz: number; kind: number } // kind: 0 street, 1 grass, 2 sand, 3 roof or ramp, 4 water
const CELL = 40, STEP = 5;

export class City {
  boxes: Box[] = []; ramps: Ramp[] = []; trees: [number, number, number, number][] = []; palms: [number, number, number][] = []; lamps: [number, number, number][] = []; spots: Spot[] = []; parks: [number, number][] = []; tokens: [number, number, number][] = []; trail: [number, number, number][] = [];
  private hash = new Map<number, number[]>(); private rhash = new Map<number, number[]>(); private nx: number; private nz: number; private g: Float32Array;
  constructor() { this.nx = Math.round((LAND.x1 - LAND.x0) / STEP) + 41; this.nz = Math.round((LAND.z1 - LAND.z0) / STEP) + 41; this.g = new Float32Array(this.nx * this.nz); this.terrain(); this.blocks(); this.index(); this.dress(); }
  // ---------- land
  private shore(x: number, z: number) { const cx = (LAND.x0 + LAND.x1) / 2, cz = (LAND.z0 + LAND.z1) / 2, r = 170, qx = Math.abs(x - cx) - (LAND.x1 - LAND.x0) / 2 + r, qz = Math.abs(z - cz) - (LAND.z1 - LAND.z0) / 2 + r; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r + (fbm(x * 0.008 + 3, z * 0.008, 3) - 0.44) * 46; }
  private terrain() {
    const hill = (x: number, z: number, a: number, b: number, s: number, h: number) => { const d = ((x - a) ** 2 + (z - b) ** 2) / (s * s); return h * Math.exp(-d) ; };
    const raw = (x: number, z: number) => { const d = this.shore(x, z); let y = d > -46 ? lerp(0, -9, smooth(-34, 22, d)) : 0; const n = smooth(-452, -540, z); if (n > 0) y += n * smooth(-8, -90, d) * (hill(x, z, -170, -700, 150, 74) + hill(x, z, 230, -640, 120, 34) + hill(x, z, 430, -800, 110, 26) + (fbm(x * 0.013, z * 0.013, 4) - 0.4) * 17 + 2); return y; };
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.g[j * this.nx + i] = raw(this.ox + i * STEP, this.oz + j * STEP);
    // the hill road: climbs from the northern street to the lookout, the ground is levelled along it
    const key: [number, number, number][] = [[-60, -428, 0], [-60, -470, 0.4], [-40, -520, 3], [30, -560, 8], [70, -620, 14], [40, -690, 20], [-40, -720, 26], [-60, -660, 32], [-110, -600, 38], [-190, -585, 44], [-255, -640, 51], [-262, -715, 58], [-215, -770, 65], [-150, -760, 71], [-140, -712, 74], [-172, -694, 75]];
    for (let k = 0; k < key.length - 1; k++) { const p = (i: number) => key[clamp(i, 0, key.length - 1)], [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)]; for (let t = 0; t < 1; t += 0.05) { const q = (i: 0 | 1 | 2) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3); this.trail.push([q(0), q(1), Math.max(0, q(2))]); } } this.trail.push(key[key.length - 1]);
    const near = new Float32Array(this.g.length).fill(1e9), ty = new Float32Array(this.g.length); for (const [x, z, y] of this.trail) { const ci = Math.round((x - this.ox) / STEP), cj = Math.round((z - this.oz) / STEP); for (let j = cj - 8; j <= cj + 8; j++) for (let i = ci - 8; i <= ci + 8; i++) { if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; const d = Math.hypot(this.ox + i * STEP - x, this.oz + j * STEP - z), k = j * this.nx + i; if (d < near[k]) { near[k] = d; ty[k] = y; } } }
    for (let k = 0; k < this.g.length; k++) if (near[k] < 34) this.g[k] = lerp(ty[k], this.g[k], smooth(9, 32, near[k]));
  }
  private get ox() { return LAND.x0 - 20 * STEP; } private get oz() { return LAND.z0 - 20 * STEP; }
  land(x: number, z: number) { if (Math.abs(x) < 430 && Math.abs(z) < 430) return 0; const u = clamp((x - this.ox) / STEP, 0, this.nx - 1.001), v = clamp((z - this.oz) / STEP, 0, this.nz - 1.001), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * this.nx + i, g = this.g; return (g[k] * (1 - s) + g[k + 1] * s) * (1 - t) + (g[k + this.nx] * (1 - s) + g[k + this.nx + 1] * s) * t; }
  onTrail(x: number, z: number) { if (z > -425) return false; for (let i = 0; i < this.trail.length; i += 2) { const t = this.trail[i]; if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < 52) return true; } return false; }
  /** Is this point on a paved street (or runway, apron, link road)? */
  paved(x: number, z: number) { if (z > 430) return (z > 508 && z < 690 && x > -420 && x < 560) || (Math.abs(x - 60) < 9 && z < 520) || (Math.abs(x - 300) < 9 && z < 520); if (Math.abs(x) > 428 || z < -428) return x > 428 ? x < 575 && Math.abs(z - 60) < 190 : this.onTrail(x, z); return ROADS.some((r) => Math.abs(x - r) < HALF || Math.abs(z - r) < HALF); }
  // ---------- buildings
  private add(cx: number, cz: number, w: number, d: number, h: number, kind: Box["kind"], y = 0, c = 0) { const b = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y, h, kind, c }; this.boxes.push(b); return b; }
  private ramp(x0: number, x1: number, z0: number, z1: number, ax: "x" | "z", a: number, b: number, look: Ramp["look"] = "steel") { this.ramps.push({ x0, x1, z0, z1, ax, a, b, look }); }
  private blocks() {
    const r = rng(2026), C = [-360, -240, -120, 0, 120, 240, 360];
    for (const cx of C) for (const cz of C) { const d = Math.hypot(cx, cz), key = `${cx},${cz}`;
      if (key === "0,0") { this.add(0, 0, 34, 34, 26, "tower", 0, 7); this.add(0, 0, 26, 26, 74, "tower", 26, 7); this.add(0, 0, 18, 18, 58, "tower", 100, 7); continue; } // the Spire
      if (["-120,-120", "-120,-240", "240,-120"].includes(key)) { this.parks.push([cx, cz]); continue; }
      if (key === "240,-240") { this.yard(cx, cz); continue; }
      if (cz === 240 && Math.abs(cx) <= 240) { this.roofRun(cx, cz); continue; }
      const s = () => 0.86 + r() * 0.12;
      if (d < 200) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = 42 * s(), dd = 42 * s(), h = 34 + r() ** 1.5 * 86, x = cx + a * 24, z = cz + b * 24; const base = r() < 0.6 ? h * 0.45 : h; this.add(x, z, w, dd, base, "tower", 0, Math.floor(r() * 6)); if (base < h) this.add(x, z, w * 0.74, dd * 0.74, h - base, "tower", base, this.boxes[this.boxes.length - 1].c); }
      else if (d < 330) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { if (r() < 0.14) continue; this.add(cx + a * 24, cz + b * 24, 40 * s(), 40 * s(), 13 + r() * 24, "mid", 0, Math.floor(r() * 6)); }
      else for (let a = -1; a <= 1; a++) for (const b of [-1, 1]) { if (r() < 0.16) continue; this.add(cx + a * 31, cz + b * 25, 19 + r() * 6, 24 + r() * 8, 7 + r() * 6, "low", 0, Math.floor(r() * 6)); }
    }
    // harbour, east
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { if ((i * 7 + j * 3) % 5 === 0) continue; const n = 1 + ((i + j * 2) % 3); for (let k = 0; k < n; k++) this.add(462 + j * 17, -88 + i * 30, 12.2, 2.6 * (1 + (i % 2)), 2.6, "crate", k * 2.6, (i * 3 + j + k) % 6); } this.add(556, 190, 40, 50, 12, "hall", 0, 1); this.add(556, -100, 40, 40, 11, "hall", 0, 3); this.ramp(530, 552, 120, 128, "x", 0, 6, "wood");
    // airport, south: hangars, terminal, tower
    for (let i = 0; i < 3; i++) this.add(-300 + i * 62, 528, 46, 34, 13, "hall", 0, i); this.add(180, 527, 150, 26, 11, "deck", 0, 5); this.add(20, 524, 9, 9, 30, "wall", 0, 0); this.add(20, 524, 15, 15, 5, "tower", 30, 7);
    this.ramp(-120, -92, 600, 612, "x", 0, 6.5); this.add(-60, 470, 0.01, 0.01, 0.01, "wall", 0, 0);
    // jumps on the beach and in the hills
    this.ramp(-520, -512, -40, -14, "z", 0, 5.5, "wood"); this.ramp(-520, -512, 160, 186, "z", 5.5, 0, "wood");
  }
  /** Rooftop run: five flat roofs you can drive on, joined by jumps over the streets. */
  private roofRun(cx: number, cz: number) {
    const i = (cx + 240) / 120, z = cz + 8, H = [8, 8, 8, 14, 14][i];
    if (i === 0) { this.ramp(cx - 44, cx - 6, z - 6, z + 6, "x", 0, H); this.add(cx + 19, z, 50, 46, H, "deck", 0, 0); this.add(cx - 25, z - 17, 38, 12, 5, "low", 0, 1); this.add(cx - 25, z + 17, 38, 12, 7, "low", 0, 3); }
    else if (i === 4) { this.add(cx - 16, z, 56, 46, H, "deck", 0, 4); this.ramp(cx + 12, cx + 48, z - 6, z + 6, "x", H, 0); }
    else this.add(cx, z, 88, 46, H, "deck", 0, i);
    if (i === 2) { this.ramp(cx - 22, cx + 6, z - 6, z + 6, "x", H, 14); this.add(cx + 25, z, 38, 30, 6, "deck", H, 3); this.ramp(cx + 32, cx + 44, z - 5, z + 5, "x", 14, 17.2); }
    else if (i < 4) this.ramp(cx + 32, cx + 44, z - 5, z + 5, "x", H, H + 3.2);
    if (i === 3) this.add(cx, z + 14, 40, 10, 5, "low", H, 2); this.add(cx - 20, cz - 32, 30, 14, 9 + i * 1.5, "low", 0, i); this.add(cx + 20, cz - 32, 30, 14, 7 + i, "low", 0, i + 1);
  }
  /** Ramp Yard: a free park for jumps. */
  private yard(cx: number, cz: number) { this.ramp(cx - 44, cx - 28, cz - 6, cz + 6, "x", 0, 4.5); this.ramp(cx + 12, cx + 28, cz - 6, cz + 6, "x", 4.5, 0); this.ramp(cx - 40, cx - 30, cz + 20, cz + 44, "z", 0, 6.5); this.ramp(cx - 40, cx - 30, cz - 44, cz - 20, "z", 6.5, 0); this.ramp(cx + 34, cx + 44, cz - 20, cz + 6, "z", 0, 9); this.add(cx + 39, cz + 14, 10, 16, 9, "deck", 0, 4); this.ramp(cx - 12, cx - 4, cz + 30, cz + 40, "x", 0, 2.6, "wood"); this.ramp(cx + 4, cx + 12, cz + 30, cz + 40, "x", 2.6, 0, "wood"); }
  private index() { const put = (m: Map<number, number[]>, o: { x0: number; x1: number; z0: number; z1: number }, i: number) => { for (let a = Math.floor((o.x0 - 3) / CELL); a <= Math.floor((o.x1 + 3) / CELL); a++) for (let b = Math.floor((o.z0 - 3) / CELL); b <= Math.floor((o.z1 + 3) / CELL); b++) { const k = a * 1000 + b; (m.get(k) ?? m.set(k, []).get(k)).push(i); } }; this.boxes.forEach((b, i) => put(this.hash, b, i)); this.ramps.forEach((b, i) => put(this.rhash, b, i)); }
  private dress() {
    const r = rng(77), free = (x: number, z: number, p: number) => !this.boxes.some((b) => x > b.x0 - p && x < b.x1 + p && z > b.z0 - p && z < b.z1 + p) && !this.ramps.some((b) => x > b.x0 - p - 6 && x < b.x1 + p + 6 && z > b.z0 - p - 6 && z < b.z1 + p + 6);
    for (const a of ROADS) for (let t = -400; t <= 400; t += 40) { if (ROADS.some((q) => Math.abs(q - t) < 14)) continue; const s = (t / 40) % 2 ? 1 : -1; this.lamps.push([a + s * 9.2, t, s > 0 ? -Math.PI / 2 : Math.PI / 2]); this.lamps.push([t, a + s * 9.2, s > 0 ? Math.PI : 0]); }
    for (const a of ROADS) for (let t = -410; t <= 410; t += 15) for (const s of [-1, 1]) { if (r() < 0.45) continue; for (const [x, z] of [[a + s * 11, t], [t, a + s * 11]]) if (Math.abs(x) < 432 && Math.abs(z) < 432 && !ROADS.some((q) => Math.abs(q - x) < 9.6) && !ROADS.some((q) => Math.abs(q - z) < 9.6) && free(x, z, 1.2)) this.trees.push([x, z, 0.75 + r() * 0.5, 0]); }
    for (const [px, pz] of this.parks) for (let i = 0; i < 46; i++) { const x = px + (r() - 0.5) * 88, z = pz + (r() - 0.5) * 88; if (Math.hypot(x - px, z - pz) > 15) this.trees.push([x, z, 0.9 + r() * 0.8, 0]); }
    for (let i = 0; i < 1500; i++) { const x = lerp(LAND.x0, LAND.x1, r()), z = lerp(LAND.z0, -440, r()), y = this.land(x, z); if (y < 1.2 || this.trail.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < 130) || fbm(x * 0.012 + 9, z * 0.012, 3) < 0.4) continue; this.trees.push([x, z, 0.9 + r() * 1.1, 1]); }
    for (let z = -410; z < 420; z += 17) { const x = -446 - r() * 22; if (free(x, z, 1)) this.palms.push([x, z, 0.85 + r() * 0.4]); if (r() < 0.5) this.palms.push([-474 - r() * 20, z + 6, 0.8 + r() * 0.5]); } for (let x = -380; x < 420; x += 24) if (Math.abs(x - 60) > 14 && Math.abs(x - 300) > 14) this.palms.push([x, 446, 0.9 + r() * 0.3]);
    this.spots = [{ id: "home", name: "Rosa's garage", x: 96, z: -9, h: 0 }, { id: "airport", name: "Solano Airfield", x: -238, z: 562, h: 0 }, { id: "pier", name: "Harbour", x: 446, z: 20, h: 0 }, { id: "yard", name: "Ramp Yard", x: 187, z: -240, h: Math.PI / 2 }, { id: "roofs", name: "Rooftop Run", x: -309, z: 248, h: Math.PI / 2 }, { id: "look", name: "Lookout Hill", x: -172, z: -694, h: 2.4, y: 75 }, { id: "beach", name: "West Beach", x: -452, z: -60, h: 0 }, { id: "spire", name: "Solano Spire", x: 0, z: 54, h: Math.PI }];
    this.spots[0].x = 55.5; this.spots[0].z = -30;
    // 30 golden tokens: roofs, ramps, corners, hill
    const T = this.tokens, roof = (cx: number, cz: number) => { let y = 0; for (const b of this.boxes) if (cx > b.x0 && cx < b.x1 && cz > b.z0 && cz < b.z1) y = Math.max(y, b.y + b.h); return y; };
    for (const cx of [-240, -120, 0, 120, 240]) { T.push([cx === -240 ? -222 : cx - 34, roof(cx === -240 ? -222 : cx - 34, 250) + 1.2, 250], cx === 240 ? [262, 15.2, 248] : [cx + 60, cx === 0 ? 20 : cx < 0 ? 14 : 19.5, 248]); }
    for (const i of [30, 90, 150, 200, 250, this.trail.length - 2]) { const t = this.trail[Math.min(i, this.trail.length - 1)]; T.push([t[0], this.land(t[0], t[1]) + 1.2, t[1]]); }
    for (const [x, z] of [[-120, -120], [-120, -240], [240, -120], [-505, 60], [-490, 320], [520, 60], [470, 215], [180, 575], [-238, 600], [500, 660], [-360, 660]]) T.push([x, this.land(x, z) + 1.2, z]); T.push([216, 8.6, -240], [279, 10.6, -226], [209, 9.4, -190]);
  }
  // ---------- questions the vehicles ask
  /** The surface under a point, seen from height y. */
  ground(x: number, z: number, y: number, o: Ground, step = 0.55): Ground {
    const e = 1.5; o.y = this.land(x, z); if (Math.abs(x) < 428 && Math.abs(z) < 428) { o.gx = o.gz = 0; } else { o.gx = (this.land(x + e, z) - this.land(x - e, z)) / (2 * e); o.gz = (this.land(x, z + e) - this.land(x, z - e)) / (2 * e); }
    o.kind = o.y < SEA + 0.35 ? 4 : this.paved(x, z) ? 0 : this.sand(x, z) ? 2 : Math.abs(x) < 430 && Math.abs(z) < 430 && !this.green(x, z) ? 0 : 1;
    const k = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL); for (const i of this.hash.get(k) ?? []) { const b = this.boxes[i], t = b.y + b.h; if (t > o.y && t <= y + step && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) { o.y = t; o.gx = o.gz = 0; o.kind = 3; } }
    for (const i of this.rhash.get(k) ?? []) { const p = this.ramps[i]; if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue; const L = p.ax === "x" ? p.x1 - p.x0 : p.z1 - p.z0, t = (p.ax === "x" ? x - p.x0 : z - p.z0) / L, h = lerp(p.a, p.b, t); if (h >= o.y - 0.02 && h <= y + 0.9) { o.y = h; const s = (p.b - p.a) / L; o.gx = p.ax === "x" ? s : 0; o.gz = p.ax === "z" ? s : 0; o.kind = 3; } }
    return o;
  }
  green(x: number, z: number) { return this.parks.some(([a, b]) => Math.abs(x - a) < 48 && Math.abs(z - b) < 48); }
  sand(x: number, z: number) { return this.shore(x, z) > -62 && !(x > 428 && Math.abs(z - 60) < 200) && this.land(x, z) < 1.4; }
  /** Pushes a round body out of walls. Returns the push direction and depth of the last contact, or null. */
  push(p: { x: number; z: number }, y: number, r: number, tall = 1.3): [number, number, number] | null {
    let hit: [number, number, number] | null = null; const k = Math.floor(p.x / CELL) * 1000 + Math.floor(p.z / CELL);
    const solid = (x0: number, x1: number, z0: number, z1: number) => { const cx = clamp(p.x, x0, x1), cz = clamp(p.z, z0, z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) return; let nx: number, nz: number, dep: number; if (d > 1e-4) { nx = dx / d; nz = dz / d; dep = r - d; } else { const a = p.x - x0, b = x1 - p.x, c = p.z - z0, e = z1 - p.z, m = Math.min(a, b, c, e); nx = m === a ? -1 : m === b ? 1 : 0; nz = nx ? 0 : m === c ? -1 : 1; dep = m + r; } p.x += nx * dep; p.z += nz * dep; hit = [nx, nz, dep]; };
    for (const i of this.hash.get(k) ?? []) { const b = this.boxes[i]; if (b.y + b.h <= y + 0.6 || b.y >= y + tall) continue; solid(b.x0, b.x1, b.z0, b.z1); }
    for (const i of this.rhash.get(k) ?? []) { const q = this.ramps[i], L = q.ax === "x" ? q.x1 - q.x0 : q.z1 - q.z0, t = clamp((q.ax === "x" ? p.x - q.x0 : p.z - q.z0) / L), h = lerp(q.a, q.b, t), lo = Math.min(q.a, q.b); if (h <= y + 0.9 || lo > y + tall) continue; const cut = (y + 0.9 - q.a) / (q.b - q.a); // only the part that is higher than the body is a wall
      let x0 = q.x0, x1 = q.x1, z0 = q.z0, z1 = q.z1; if (q.ax === "x") { const c = q.x0 + clamp(cut) * L; if (q.b > q.a) x0 = c; else x1 = c; } else { const c = q.z0 + clamp(cut) * L; if (q.b > q.a) z0 = c; else z1 = c; } solid(x0, x1, z0, z1); }
    return hit;
  }
  /** Highest solid thing at a point: for cameras and aeroplanes. */
  top(x: number, z: number) { let y = this.land(x, z); const k = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL); for (const i of this.hash.get(k) ?? []) { const b = this.boxes[i]; if (x > b.x0 - 0.4 && x < b.x1 + 0.4 && z > b.z0 - 0.4 && z < b.z1 + 0.4) y = Math.max(y, b.y + b.h); } return y; }
  /** Nearest street crossing. */
  node(x: number, z: number): [number, number] { const n = (v: number) => ROADS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)); return [n(x), n(z)]; }
  /** Street route between two points, along the grid. */
  route(x: number, z: number, tx: number, tz: number): [number, number][] { const a = this.node(x, z), b = this.node(tx, tz), out: [number, number][] = [[x, z]]; if (Math.abs(x) < 440 && Math.abs(z) < 440) out.push([a[0], a[1]]); else out.push(a); const sx = Math.abs(tx - x) > Math.abs(tz - z); if (sx) out.push([b[0], a[1]]); else out.push([a[0], b[1]]); out.push(b, [tx, tz]); return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 3); }
}
