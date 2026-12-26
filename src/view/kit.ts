import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm, noise, rng } from "../core/math.ts";

/** Shared time for every animated shader. */
export const time = { value: 0 };
export type G = THREE.BufferGeometry;
const C = new THREE.Color();
/** Give a geometry one colour (or a colour per point) and place it. */
export function P(g: G, color: number | string | ((x: number, y: number, z: number) => number | string), x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1, glow = 1): G {
  if (g.index) g = g.toNonIndexed(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)));
  const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { C.set(typeof color === "function" ? color(p.getX(i), p.getY(i), p.getZ(i)) : color); c[i * 3] = C.r * glow; c[i * 3 + 1] = C.g * glow; c[i * 3 + 2] = C.b * glow; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k); return g;
}
export const M = (l: G[]) => mergeGeometries(l);
export const box = (w: number, h: number, d: number, b = Math.min(w, h, d) * 0.08) => { // bevelled box standing on y = 0
  const s = new THREE.Shape(), x = w / 2 - b, y = d / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * b), bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, b, 0); return g; };
export const cyl = (a: number, b: number, h: number, n = 10) => { const g = new THREE.CylinderGeometry(a, b, h, n); g.translate(0, h / 2, 0); return g; };
export function rough(g: G, amp: number, f = 1, seed = 0, flat = true) { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), k = (fbm(v.x * f + seed + v.y * 0.7 * f, v.z * f + seed * 1.7 - v.y * 0.6 * f, 3) - 0.44) * 2 * amp; v.addScaledVector(n, k); p.setXYZ(i, v.x, v.y, v.z); } const o = flat && g.index ? g.toNonIndexed() : g; o.computeVertexNormals(); return o; }

/** Collects thousands of objects and draws them as instanced groups per map square, so far squares can be skipped. */
export class Scatter {
  private map = new Map<string, { g: G; m: THREE.Material; shadow: boolean; l: { x: number; z: number; mat: THREE.Matrix4; c?: THREE.Color }[] }>(); cell: number;
  constructor(cell = 260) { this.cell = cell; }
  def(key: string, g: G, m: THREE.Material, shadow = true) { this.map.set(key, { g, m, shadow, l: [] }); }
  add(key: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1, c?: THREE.Color, rx = 0) { this.map.get(key).l.push({ x, z, c, mat: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, "YXZ")), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)) }); }
  build(parent: THREE.Object3D, layers: Record<string, number> = {}) {
    const out: THREE.InstancedMesh[] = [];
    for (const [key, d] of this.map) { const cells = new Map<string, typeof d.l>(); for (const o of d.l) { const k = `${Math.floor(o.x / this.cell)},${Math.floor(o.z / this.cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(o); }
      for (const l of cells.values()) { const im = new THREE.InstancedMesh(d.g, d.m, l.length); l.forEach((o, i) => { im.setMatrixAt(i, o.mat); if (o.c) im.setColorAt(i, o.c); }); im.castShadow = d.shadow; im.receiveShadow = d.shadow; im.computeBoundingSphere(); d.g.boundingSphere ?? d.g.computeBoundingSphere(); im.userData.size = d.g.boundingSphere.radius * Math.max(...l.map((o) => o.mat.getMaxScaleOnAxis())); im.matrixAutoUpdate = false; if (layers[key]) im.layers.enable(layers[key]); parent.add(im); out.push(im); } }
    return out;
  }
}

/** Seamless grain texture: r fine, g medium, b large, a fine cracks. Made in code, nothing is downloaded. */
let grain: THREE.DataTexture;
export function grainTex() {
  if (grain) return grain; const n = 256, d = new Uint8Array(n * n * 4), r = rng(5), lat = (f: number, seed: number) => { const g = new Float32Array(f * f), q = rng(seed); for (let i = 0; i < g.length; i++) g[i] = q(); return (x: number, y: number) => { const u = (x / n) * f, v = (y / n) * f, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, S = s * s * (3 - 2 * s), T = t * t * (3 - 2 * t), G = (i: number, j: number) => g[(j % f) * f + (i % f)]; return (G(a, b) * (1 - S) + G(a + 1, b) * S) * (1 - T) + (G(a, b + 1) * (1 - S) + G(a + 1, b + 1) * S) * T; }; };
  const o = (fs: number[], s: number) => { const l = fs.map((f, i) => lat(f, s + i)); return (x: number, y: number) => { let v = 0, a = 1, w = 0; for (const q of l) { v += q(x, y) * a; w += a; a *= 0.55; } return v / w; }; }, A = o([128, 64], 1), B = o([16, 32, 64], 9), L = o([4, 8, 16, 32], 20), K = o([8, 16, 32], 31);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = (A(x, y) * 0.7 + r() * 0.3) * 255; d[i + 1] = B(x, y) * 255; d[i + 2] = L(x, y) * 255; d[i + 3] = Math.min(255, Math.abs(K(x, y) - 0.5) * 2200); }
  grain = new THREE.DataTexture(d, n, n); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 8; grain.needsUpdate = true; return grain;
}
export { fbm, noise, rng };
