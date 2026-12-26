import * as THREE from "three";
import type { Path } from "../track/path.ts";
import type { Track } from "../track/tracks.ts";
import { clamp, lerp, mod, smooth } from "../core/math.ts";
import { grainTex, time } from "./kit.ts";

export interface RoadU { uRefl: THREE.IUniform; uRM: THREE.IUniform; uReflOn: THREE.IUniform }
/** Is this point (on the edge of path a) inside the corridor of path b? Used to open the barriers at junctions. */
export const inside = (b: Path, x: number, z: number, pad: number) => { const q = b.near(x, z); if (!b.closed && (q.u < 0.6 || q.u > b.n - 1.6)) return false; return Math.abs(q.lat) < b.val(b.hw, q.u) + b.verge + pad; };
const LAT = [-1, -0.999, -0.5, 0, 0.5, 0.999, 1];
export function buildRoad(T: Track, q: { bump: boolean }) {
  const th = T.def.theme, group = new THREE.Group(), u: RoadU = { uRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }), vergeC = { city: 0x2a2c31, mountain: 0x545c31, desert: 0xb06a40, coast: 0x8f8b58 }[th], tarC = { city: 0x121317, mountain: 0x2c2c30, desert: 0x3c3835, coast: 0x37373a }[th], dirtC = { city: 0x24252a, mountain: 0x5e4c3a, desert: 0xa65f38, coast: 0xa8946c }[th];
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { uG: { value: grainTex() }, uVerge: { value: new THREE.Color(vergeC) }, uTar: { value: new THREE.Color(tarC) }, uDirt: { value: new THREE.Color(dirtC) }, uWet: { value: T.def.wet ?? 0 }, uT: time, uLen: { value: T.main.len } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aR; attribute vec3 aQ; varying vec4 vR; varying vec3 vQ; varying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvR = aR; vQ = aQ; vW = (modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec4 vR; varying vec3 vQ; varying vec3 vW; uniform sampler2D uG, uRefl; uniform mat4 uRM; uniform vec3 uVerge, uTar, uDirt; uniform float uWet, uT, uLen, uReflOn; float rgh_, pud_, lamp_; vec4 g1_;
      float fs_, fl_; // pixel size along and across the road, measured once outside every branch
      float ln_(float x, float c, float w, float a){ a = max(a, 1e-4); return 1.-smoothstep(w-a, w+a, abs(x-c)); }`)
      .replace("#include <map_fragment>", `
        float lat = vR.x, S = vR.y, hw = vR.z, ed = hw - abs(lat); fs_ = fwidth(S); fl_ = fwidth(lat); g1_ = texture2D(uG, vW.xz*.31); vec4 g2 = texture2D(uG, vW.xz*.023); vec4 g3 = texture2D(uG, vec2(S*.004, lat*.05));
        float wear = exp(-(lat-vQ.x)*(lat-vQ.x)/3.61); vec3 tar = uTar*(.72+.56*g1_.r)*(.6+.85*g2.g); float pt = step(.965, fract(sin(floor(S/17.)*91.7)*437.5))*step(fract(S/17.),.45)*step(abs(lat-hw*.35),1.6); tar *= 1.-.38*pt; tar *= 1.-.22*smoothstep(.5,.0,abs(abs(lat-vQ.x)-.78))*g3.b; tar *= 1.-.34*wear*(.6+.6*g3.g); tar *= .82+.18*smoothstep(0., 26., g2.a*255.);
        float dirt = vQ.y; tar = mix(tar, uDirt*(.55+.7*g1_.r)*(.75+.5*g2.g), dirt);
        rgh_ = mix(.9-.16*wear, .97, dirt); vec3 white = vec3(.78,.78,.74)*(.72+.34*g1_.g), col = tar; float paint = 0.;
        if (dirt < .5) { float e = ln_(ed, .38, .085, fl_); paint = e; float dash = step(.5, fract(S/12.))*ln_(lat, 0., .075, fl_); paint = max(paint, dash); paint *= smoothstep(.12,.42,g2.r*.5+g1_.g*.55); col = mix(col, white, paint*.9);
          float kb = smoothstep(.45,.55,vR.w)*step(-1.02, ed)*step(ed, .06); vec3 kc = mix(vec3(.62,.045,.03), vec3(.78), step(.5, fract(S/3.2))); col = mix(col, kc*(.7+.4*g1_.r), kb); rgh_ = mix(rgh_, .55, max(paint, kb));
          float s0 = min(S, uLen-S); if (s0 < 1.3 && ed > .4) { vec2 q = floor(vec2(lat/.65, (S < 10. ? S : S-uLen)/.65)); col = mix(vec3(.02), vec3(.82), mod(q.x+q.y,2.))*(.8+.3*g1_.r); }
          float back = uLen-S; if (back > 8. && back < 66. && abs(abs(lat)-3.) < 1.5) { float r = mod(back-9.5+(lat>0.?-5.:0.), 10.); float side = max(ln_(abs(abs(lat)-3.), 1.35, .06, fl_)*step(r,2.6), ln_(r, .1, .07, fs_)); col = mix(col, white, side*.85); }
          float vg = smoothstep(0., .25, -ed-1.*step(.5,vR.w)-.08); vec3 v = uVerge*(.5+.85*g1_.r)*(.65+.7*g2.g); ${th === "city" ? "v = uVerge*(.8+.35*g1_.r); v *= 1.-.5*max(ln_(fract(S/1.6),.5,.018, fs_/1.6), ln_(-ed, .85, .02, fl_)); v = mix(v, vec3(.34,.33,.31), ln_(-ed,.12,.13, fl_));" : "v = mix(v, uDirt*(.6+.7*g1_.r), smoothstep(1.4,.0,-ed)*.75);"} col = mix(col, v, vg); rgh_ = mix(rgh_, .95, vg);
        }
        pud_ = 0.; if (uWet > 0.) { pud_ = smoothstep(.46,.6, g2.b*.75+g2.g*.25+ (ed<1.8 && ed>0.? .06*(1.8-ed):0.)); col *= mix(.62, .4, pud_); rgh_ = mix(mix(.34,.52,g1_.r), .045, pud_); }
        lamp_ = 0.; diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rgh_;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${q.bump ? `{ vec2 e = vec2(.004,0.); float a = texture2D(uG, vW.xz*.31+e.xy).r-g1_.r, b = texture2D(uG, vW.xz*.31+e.yx).r-g1_.r; float f = smoothstep(26.,3.,length(vViewPosition))*(1.-pud_)*.5; normal = normalize(normal + (viewMatrix*vec4(-a*f,0.,-b*f,0.)).xyz); }` : ""}
        if (uWet > 0.) { vec2 w = vW.xz*1.7, c = floor(w), f = fract(w)-.5; float h = fract(sin(dot(c,vec2(127.1,311.7)))*43758.5), t = fract(uT*1.1+h); float d = length(f - (vec2(h,fract(h*37.))-.5)*.4); float r = sin((d-t*.5)*52.)*smoothstep(.09,.0,abs(d-t*.5))*(1.-t)*smoothstep(38.,6.,length(vViewPosition)); normal = normalize(normal + (viewMatrix*vec4(normalize(f+.001)*r*.32,0.,0.).xzyw).xyz); }`)
      .replace("#include <emissivemap_fragment>", `
        if (uWet > 0.) { float lp = mod(S, 42.)-21.; float side = mod(floor(S/42.),2.)*2.-1.; float d2 = lp*lp*.011+(lat-side*(hw-2.))*(lat-side*(hw-2.))*.014; totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.72,.42)*2.6*exp(-d2*1.6);
          if (uReflOn > .5) { vec4 p = uRM*vec4(vW,1.); vec2 n = (normal.xy-normalize(vNormal).xy)*.16 + (g1_.rg-.5)*mix(.05,.006,pud_); vec3 V = normalize(cameraPosition-vW); float F = .045+.955*pow(1.-clamp(V.y,0.,1.),4.2); vec3 rf = vec3(0.); float sp = mix(.022,.0025,pud_); for (int i=0;i<4;i++) rf += min(texture2D(uRefl, p.xy/p.w + n + vec2(0., float(i)*sp)).rgb, vec3(6.)); totalEmissiveRadiance += rf*.25*F*mix(.5,1.05,pud_); } }`);
  };
  for (const p of [T.main, T.short]) { const isShort = p === T.short, cols: number[] = LAT, rows = p.closed ? p.n + 1 : p.n, pos: number[] = [], aR: number[] = [], aQ: number[] = [], idx: number[] = [], K = new Float32Array(p.n); for (let i = 0; i < p.n; i++) for (let j = -4; j <= 4; j++) { const v = Math.abs(p.k[p.closed ? mod(i + j, p.n) : clamp(i + j, 0, p.n - 1)]); if (v > 0.0085) K[i] = 1; }
    for (let r = 0; r < rows; r++) { const i = r % p.n, hw = p.hw[i], v = p.verge, xs = [-hw - v, -hw - 0.02, -hw * 0.5, 0, hw * 0.5, hw + 0.02, hw + v]; let up = 0; if (isShort) { const m = T.main.near(p.x[i], p.z[i]); up = 0.03 - 0.05 * smooth(T.def.width + 5, T.def.width - 3, Math.abs(m.lat)); }
      for (const x of xs) { const a = p.at(r === p.n ? 0 : i, x); let y = a.y + (isShort ? up : 0); if (isShort) { const m = T.main.near(a.x, a.z, T.main.near(p.x[i], p.z[i]).u); if (Math.abs(m.lat) < T.main.hw[0] + T.main.verge + 0.4) y = T.main.ground(m.u, m.lat) - 0.05; } pos.push(a.x, y, a.z); aR.push(x, r * p.step, hw, isShort ? 0 : K[i]); aQ.push(isShort ? 0 : T.line.lat[i], isShort ? (th === "city" || th === "coast" ? 0 : 1) : 0, 0); } }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols.length - 1; c++) { const a = r * 7 + c, b = a + 1, d = a + 7, e = d + 1; idx.push(a, b, d, b, e, d); }
    // cut into pieces so that road outside the view is not drawn
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute("aR", new THREE.Float32BufferAttribute(aR, 4)); G.setAttribute("aQ", new THREE.Float32BufferAttribute(aQ, 3)); G.setIndex(idx); G.computeVertexNormals(); const n = G.attributes.normal; if (n.getY(10) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; G.setIndex(idx); G.computeVertexNormals(); }
    if (p.closed) for (let c = 0; c < 7; c++) { const e = (rows - 1) * 7 + c; n.setXYZ(e, n.getX(c), n.getY(c), n.getZ(c)); } const per = 40 * 36;
    for (let s = 0; s < idx.length; s += per) { const g = new THREE.BufferGeometry(); for (const k of ["position", "normal", "aR", "aQ"]) g.setAttribute(k, G.attributes[k]); g.setIndex(idx.slice(s, s + per)); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of idx.slice(s, s + per)) b.expandByPoint(v.fromArray(pos, i * 3)); g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingBox = b; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); } }
  return { group, u, mat };
}
/** A profile (offset, height) swept along both edges of a path. Skips places where the other road joins. */
export function sweep(T: Track, p: Path, prof: [number, number][], opt: { off: number; sides?: number[]; keep?: (i: number) => boolean; uvLen?: number; cut?: number }) {
  const out: THREE.BufferGeometry[] = [], other = p === T.main ? T.short : T.main, sides = opt.sides ?? [1, -1];
  for (const sd of sides) { const rows = p.closed ? p.n + 1 : p.n, ok = (i: number) => { i = p.closed ? mod(i, p.n) : clamp(i, 0, p.n - 1); if (opt.keep && !opt.keep(i)) return false; const a = p.at(i, sd * (p.hw[i] + p.verge + opt.off)); return !inside(other, a.x, a.z, opt.cut ?? 0.1); }, flags = Array.from({ length: rows }, (_, i) => ok(i)); const P = prof.length, pos: number[] = [], uv: number[] = [], idx: number[] = []; let seg = 0; const flush = () => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos.splice(0), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv.splice(0), 2)); g.setIndex(idx.splice(0)); g.computeVertexNormals(); out.push(g); seg = 0; };
    for (let r = 0; r < rows; r++) { if (!flags[r]) { flush(); pos.length = uv.length = 0; seg = 0; continue; } const i = r % p.n; for (let k = 0; k < P; k++) { const a = p.at(i, sd * (p.hw[i] + p.verge + opt.off + prof[k][0])); pos.push(a.x, p.ground(i, sd * (p.hw[i] + p.verge)) + prof[k][1], a.z); uv.push((r * p.step) / (opt.uvLen ?? 4), k / (P - 1)); } if (seg > 0) for (let k = 0; k < P - 1; k++) { const a = (seg - 1) * P + k, b = a + 1, c = a + P, d = c + 1; sd > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); } seg++; if (seg > 46) { flush(); r--; } } flush(); }
  return out;
}
export { lerp };
