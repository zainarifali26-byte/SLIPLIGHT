import { Path, racingLine, type Line } from "./path.ts";
import { mod } from "../core/math.ts";

export type Theme = "city" | "mountain" | "desert" | "coast";
export interface TrackDef {
  id: string; name: string; place: string; theme: Theme; blurb: string; laps: number; width: number; verge: number; stars: number; seed: number;
  pts: number[][]; short: number[][]; jumps?: { at: number; h: number; len: number }[]; tunnel?: [number, number][]; bridge?: [number, number][]; wet?: number; rough: number;
}
// [x, z, height] control points. The road runs through them in order.
export const TRACKS: TrackDef[] = [
  { id: "neon", name: "Kurogane Loop", place: "Harbour district, 1:40 AM", theme: "city", blurb: "Rain on black asphalt, signs in every puddle. Long straights, square corners.", laps: 3, width: 9, verge: 1.6, stars: 0, seed: 11, wet: 1, rough: 0.62,
    pts: [[0, -330], [230, -335], [430, -300], [505, -165], [440, -30], [300, 25], [265, 140], [345, 245], [330, 385], [180, 440], [20, 400], [-60, 280], [-190, 225], [-330, 300], [-470, 245], [-500, 90], [-405, -20], [-420, -160], [-370, -290], [-210, -335]],
    short: [[262, 118], [225, 190], [150, 262], [70, 330], [2, 372]] },
  { id: "ridge", name: "Tindra Pass", place: "Pine ridge, sunset", theme: "mountain", blurb: "Eighty metres of climb, a hairpin over the valley and a blind crest.", laps: 3, width: 7.6, verge: 2.6, stars: 6, seed: 23, rough: 0.62,
    pts: [[0, 0, 0], [170, -30, 2], [330, -120, 10], [470, -90, 20], [560, 40, 32], [500, 170, 44], [360, 190, 54], [270, 280, 64], [350, 400, 74], [300, 530, 80], [140, 545, 78], [40, 440, 70], [-60, 350, 62], [-200, 400, 54], [-340, 350, 44], [-390, 210, 34], [-290, 110, 24], [-330, -10, 14], [-240, -90, 6], [-110, -50, 1]],
    short: [[352, 192, 54.5], [255, 225, 60], [160, 330, 67], [70, 402, 69], [10, 400, 67.5]] },
  { id: "mesa", name: "Red Mesa Run", place: "Canyon road, 2 PM", theme: "desert", blurb: "Three jumps, a rock arch across the road and nowhere to hide from the sun.", laps: 3, width: 9.2, verge: 4.5, stars: 14, seed: 37, rough: 0.82, jumps: [{ at: 0.115, h: 2.1, len: 26 }, { at: 0.47, h: 2.6, len: 30 }, { at: 0.79, h: 2.0, len: 26 }],
    pts: [[0, 0, 0], [200, 10, 0], [400, -20, 3], [560, -130, 10], [690, -80, 16], [700, 80, 18], [570, 170, 14], [420, 150, 9], [300, 230, 7], [340, 370, 10], [260, 490, 14], [90, 500, 14], [-60, 430, 10], [-180, 480, 8], [-330, 440, 10], [-400, 300, 12], [-300, 190, 8], [-340, 60, 5], [-220, -20, 1]],
    short: [[572, 166, 14.2], [470, 235, 12], [400, 310, 10], [345, 385, 10.5], [312, 440, 12]] },
  { id: "azure", name: "Costa Brisa", place: "Coast road, 8 AM", theme: "coast", blurb: "White town, a long bridge over the bay and a tunnel that ends in sunlight.", laps: 3, width: 8.4, verge: 2.2, stars: 22, seed: 53, rough: 0.78, tunnel: [[0.555, 0.655]], bridge: [[0.16, 0.315]],
    pts: [[0, 0, 7], [150, -20, 7], [310, -50, 9], [470, -10, 14], [620, 90, 19], [730, 230, 19], [710, 390, 14], [590, 470, 11], [470, 420, 12], [370, 480, 15], [290, 600, 20], [130, 640, 24], [-40, 590, 25], [-190, 500, 22], [-230, 370, 18], [-130, 290, 15], [-170, 170, 11], [-260, 90, 8], [-150, 10, 7]],
    short: [[-226, 395, 19], [-250, 325, 17], [-276, 245, 14], [-283, 168, 11], [-262, 98, 8], [-222, 58, 7.5]] },
];
export interface Track { def: TrackDef; reverse: boolean; main: Path; short: Path; sIn: number; sOut: number; line: Line; bbox: number[]; inTunnel: (u: number) => boolean; inBridge: (u: number) => boolean }
const SCALE = 1.3;
const cache = new Map<string, Track>();
export function buildTrack(id: string, reverse = false): Track {
  const key = id + reverse, hit = cache.get(key); if (hit) return hit;
  const def = TRACKS.find((t) => t.id === id), flip = (r: [number, number]): [number, number] => [1 - r[1], 1 - r[0]];
  let pts = def.pts.map((p) => [p[0] * SCALE, p[1] * SCALE, (p[2] ?? 0) * 1.1]), sh = def.short.map((p) => [p[0] * SCALE, p[1] * SCALE, (p[2] ?? 0) * 1.1]); if (reverse) { pts = [pts[0], ...pts.slice(1).reverse()]; sh = sh.reverse(); }
  const jumps = def.jumps?.map((j) => (reverse ? { ...j, at: 1 - j.at - 0.012 } : j));
  const main = new Path(pts, { closed: true, width: def.width, verge: def.verge, jumps }), short = new Path(sh, { closed: false, width: 4.6, verge: 1.2 });
  const a = main.near(short.x[0], short.z[0]), b = main.near(short.x[short.n - 1], short.z[short.n - 1]);
  // the ends of the shortcut follow the height of the main road
  for (let i = 0; i < short.n; i++) { const m = main.near(short.x[i], short.z[i]), w = Math.max(0, 1 - (Math.abs(m.lat) - def.width) / 14); if (m.d < def.width + 16) { const t = Math.min(1, w); short.y[i] += (main.ground(m.u, m.lat) - short.y[i]) * t; short.bank[i] *= 1 - t; } }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < main.n; i++) { x0 = Math.min(x0, main.x[i]); x1 = Math.max(x1, main.x[i]); z0 = Math.min(z0, main.z[i]); z1 = Math.max(z1, main.z[i]); }
  const inR = (rs?: [number, number][]) => { const r = (rs ?? []).map((q) => (reverse ? flip(q) : q)); return (u: number) => { const f = mod(u, main.n) / main.n; return r.some((q) => f >= q[0] && f <= q[1]); }; };
  const t: Track = { def, reverse, main, short, sIn: a.u, sOut: b.u, line: racingLine(main), bbox: [x0, x1, z0, z1], inTunnel: inR(def.tunnel), inBridge: inR(def.bridge) };
  cache.set(key, t); return t;
}
