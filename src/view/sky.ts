import * as THREE from "three";
import type { Theme } from "../track/tracks.ts";
import { time } from "./kit.ts";

export interface Mood { sun: [number, number, number]; sunCol: number; sunI: number; zen: number; hor: number; low: number; fog: number; fogD: number; env: number; cloud: number; cloudCol: number; stars: number; exposure: number; lift: [number, number, number]; gain: [number, number, number]; sat: number; head: number; bloom: number }
export const MOODS: Record<Theme, Mood> = {
  city: { sun: [-0.35, 0.75, 0.4], sunCol: 0x8fb0ff, sunI: 0.55, zen: 0x04060d, hor: 0x2c2440, low: 0x0b0d14, fog: 0x191a2c, fogD: 0.0036, env: 0.9, cloud: 0.75, cloudCol: 0x3a2c48, stars: 0.0, exposure: 1.25, lift: [0.004, 0.004, 0.012], gain: [1.02, 0.99, 1.08], sat: 1.12, head: 1, bloom: 1 },
  mountain: { sun: [-0.72, 0.24, 0.5], sunCol: 0xffb273, sunI: 5.6, zen: 0x34558c, hor: 0xffb98a, low: 0x5a4a4a, fog: 0xc29a90, fogD: 0.00105, env: 1.15, cloud: 0.62, cloudCol: 0xffc9a4, stars: 0, exposure: 1.18, lift: [0.006, 0.002, 0.01], gain: [1.02, 1.0, 0.99], sat: 1.1, head: 0.45, bloom: 0.8 },
  desert: { sun: [0.42, 0.72, 0.45], sunCol: 0xfff0d6, sunI: 4.9, zen: 0x215fa8, hor: 0xe8d6bd, low: 0x9a6a44, fog: 0xe2c6a4, fogD: 0.00085, env: 0.8, cloud: 0.36, cloudCol: 0xffffff, stars: 0, exposure: 0.82, lift: [0.004, 0.002, 0], gain: [1.04, 1, 0.95], sat: 1.12, head: 0, bloom: 0.45 },
  coast: { sun: [0.55, 0.5, -0.62], sunCol: 0xffe8c6, sunI: 4.4, zen: 0x1f66b0, hor: 0xd5e9ef, low: 0x3f6d7c, fog: 0xc4dce6, fogD: 0.00095, env: 0.85, cloud: 0.55, cloudCol: 0xffffff, stars: 0, exposure: 1.0, lift: [0, 0.003, 0.006], gain: [1.02, 1.0, 0.99], sat: 1.2, head: 0, bloom: 0.5 },
};
export const SKY_GLSL = /* glsl */ `
  float sh_(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float sn_(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(sh_(i),sh_(i+vec2(1,0)),f.x),mix(sh_(i+vec2(0,1)),sh_(i+vec2(1,1)),f.x),f.y); }
  float sf_(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*sn_(p); p=p*2.03+7.1; a*=.5; } return s; }`;
export function makeSky(m: Mood) {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { zen: { value: new THREE.Color(m.zen) }, hor: { value: new THREE.Color(m.hor) }, low: { value: new THREE.Color(m.low) }, sun: { value: new THREE.Vector3(...m.sun).normalize() }, sunC: { value: new THREE.Color(m.sunCol).multiplyScalar(m.sunI) }, cc: { value: new THREE.Color(m.cloudCol) }, cloud: { value: m.cloud }, night: { value: m.sunI < 1 ? 1 : 0 }, t: time },
    vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 d; uniform vec3 zen,hor,low,sun,sunC,cc; uniform float cloud,night,t; ${SKY_GLSL}
      void main(){ vec3 v = normalize(d); float h = v.y; vec3 c = mix(hor, zen, pow(clamp(h*1.25,0.,1.), .55)); c = mix(c, low, smoothstep(.0,-.12,h));
        float s = max(dot(v,sun),0.); c += sunC*(pow(s,8.)*.045 + pow(s,64.)*.12)*(1.-night*.9); c += sunC*smoothstep(.9994,.9998,s)*12.*(1.-night);
        if (h > .01) { vec2 p = v.xz/(h+.16)*1.15 + t*.0035; float n = sf_(p*1.6), k = smoothstep(1.-cloud, 1.28-cloud*.55, n+.12*sn_(p*7.)); float lit = clamp(sf_(p*1.6+sun.xz*.16)-n,-.3,.3); vec3 cl = cc*(night>.5 ? .55 : .78) - lit*1.1*(night>.5 ? .3 : .7) + sunC*pow(s,6.)*.12*(1.-night); c = mix(c, max(cl,vec3(0.)), k*smoothstep(.01,.2,h)*.88); }
        if (night > .5) c += vec3(.55,.18,.42)*pow(1.-clamp(h,0.,1.),9.)*.32*(h>-.02?1.:0.);
        gl_FragColor = vec4(c,1.); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); mesh.frustumCulled = false; mesh.renderOrder = -100; return mesh;
}
/** Light and reflections for all materials are baked from the sky itself (plus neon light for the city). */
export function makeEnv(r: THREE.WebGLRenderer, m: Mood, theme: Theme) {
  const s = new THREE.Scene(), sky = makeSky(m); (sky.material as THREE.ShaderMaterial).vertexShader = "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }"; sky.scale.setScalar(50); s.add(sky);
  if (theme === "city") { const cols = [0xff2d6b, 0x19d3ff, 0xffb347, 0x7a5cff, 0x38ffb0, 0xff5a2a]; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, w = 1.5 + ((i * 7) % 5) * 0.9, me = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.2 + ((i * 3) % 4) * 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % 6]).multiplyScalar(5), side: THREE.DoubleSide })); me.position.set(Math.sin(a) * 18, 2 + ((i * 5) % 7) * 1.5, Math.cos(a) * 18); me.lookAt(0, 0, 0); s.add(me); } for (let i = 0; i < 5; i++) { const me = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe0b8).multiplyScalar(6), side: THREE.DoubleSide })); me.position.set((i - 2) * 6, 13, 0); me.rotation.x = Math.PI / 2; s.add(me); } }
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.01, 0.1, 200); g.dispose(); return t.texture;
}
export function studioEnv(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x07080a); const L = (x: number, y: number, z: number, w: number, h: number, i: number, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  L(-1.6, 6, 0, 0.7, 11, 14); L(1.6, 6, 0, 0.7, 11, 14); L(-8, 2.4, 1, 6, 1.6, 5, 0xdfe8ff); L(8, 2, -2, 7, 0.9, 7); L(0, 2.2, 10, 9, 0.7, 5); L(0, 3, -10, 10, 1.4, 6, 0xff5a34); L(0, -3, 0, 20, 20, 0.02);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.015, 0.1, 100); g.dispose(); return t.texture;
}
