import * as THREE from "three";
import { clamp, damp, lerp, wrapPi } from "../core/math.ts";
import type { Car } from "../sim/car.ts";
import { makeCar, type CarView, type Look } from "./carmesh.ts";
import { beam, blob, flame, type Fx } from "./fx.ts";
import type { Mood } from "./sky.ts";

/** The visible car: follows the physics between two steps and adds everything you see but do not feel. */
export class Actor {
  v: CarView; car: Car; beam: THREE.Mesh | null = null; flames: THREE.Mesh[] = []; spin = 0; heat = 0; roll = 0; pitch = 0; bob = 0; bobV = 0; x = 0; y = 0; z = 0; h = 0; slope = 0; side = 0; private smoke = 0; look: Look; mood: Mood; hidden = false; private nit = 0;
  constructor(car: Car, look: Look, mood: Mood, detail = true) {
    this.car = car; this.look = look; this.mood = mood; this.v = makeCar(car.spec.id, look, { detail }); const D = this.v.design; this.v.root.rotation.order = "YXZ"; this.v.root.add(blob(D.W * 2, D.zf - D.zr)); if (mood.head > 0.4) { this.beam = beam(); this.beam.position.z = D.zf - 0.2; this.v.root.add(this.beam); }
    for (const x of D.pipes.length ? D.pipes : [-0.3, 0.3]) { const f = flame(); f.position.set(x, D.mid ? 0.62 : D.sill + 0.13, D.zr - D.br - 0.08); f.visible = false; this.v.body.add(f); this.flames.push(f); } this.v.u.uHead.value = mood.head > 0.4 ? 3.4 : 0.55; if (mood.head > 0.9) this.v.root.traverse((o) => o.layers.enable(1));
  }
  /** a = 0..1 between the previous and the current physics step */
  update(a: number, dt: number, fx: Fx | null, near = true) {
    const c = this.car, D = this.v.design; this.x = lerp(c.px, c.x, a); this.y = lerp(c.py, c.y, a); this.z = lerp(c.pz, c.z, a); this.h = c.ph + wrapPi(c.h - c.ph) * a; const p = c.path, fxn = Math.sin(this.h), fz = Math.cos(this.h), tx = p.val(p.tx, c.u), tz = p.val(p.tz, c.u), ty = p.val(p.ty, c.u), bk = p.val(p.bank, c.u), al = fxn * tx + fz * tz, cr = fxn * -tz + fz * tx;
    const sl = c.air ? clamp(c.vy / Math.max(20, c.speed), -0.16, 0.2) : ty * al - bk * cr, sd = c.air ? 0 : bk * al + ty * cr; this.slope = lerp(this.slope, sl, damp(c.air ? 3 : 16, dt)); this.side = lerp(this.side, sd, damp(16, dt)); const R = this.v.root; R.position.set(this.x, this.y, this.z); R.rotation.set(-Math.atan(this.slope), this.h, Math.atan(this.side)); R.visible = !this.hidden;
    this.roll = lerp(this.roll, clamp(-c.ax * 0.0021, -0.085, 0.085), damp(8, dt)); this.pitch = lerp(this.pitch, clamp(-c.ay * 0.0013, -0.03, 0.045), damp(7, dt)); this.bobV += (-this.bob * 190 - this.bobV * 11 - c.land * 26 * (c.air ? 0 : 1)) * Math.min(dt, 0.03); this.bob = clamp(this.bob + this.bobV * Math.min(dt, 0.03), -0.09, 0.06); const rum = (c.off || c.rough ? 0.014 : 0.0025) * clamp(c.speed / 30) * Math.sin(c.prog * 9 + c.id);
    this.v.body.rotation.set(this.pitch, 0, this.roll); this.v.body.position.y = this.bob + rum; const v = c.fwd; this.spin += (v / D.r) * dt * (c.done && c.speed < 1 ? 0 : 1); this.v.wheels.forEach((w, i) => { w.rotation.x = (i > 1 && c.drift ? this.spin * 1.25 : this.spin) % 6.28318; }); const st = clamp(-c.steer * 0.42 / (1 + c.speed * 0.012) + (c.drift ? c.drift * c.beta * 0.75 : 0), -0.6, 0.6); this.v.hubs[0].rotation.y = this.v.hubs[1].rotation.y = st; for (let i = 0; i < 4; i++) this.v.hubs[i].position.y = D.r + (c.air ? -0.07 : 0) + (i % 2 ? 1 : -1) * this.roll * -0.2;
    this.v.u.uTail.value = lerp(this.v.u.uTail.value, c.braking ? 5.5 : this.mood.head > 0.4 ? 1.5 : 0.3, damp(18, dt)); this.heat = clamp(this.heat + (c.braking && c.speed > 14 ? dt * 1.1 : -dt * 0.45)); this.v.u.uHot.value = this.heat * this.heat * 7;
    this.nit = lerp(this.nit, c.boosting ? 1 : 0, damp(14, dt)); for (const f of this.flames) { f.visible = this.nit > 0.05; f.scale.set(0.8 + this.nit * 0.7, 0.8 + this.nit * 0.7, this.nit * (0.75 + Math.random() * 0.5)); }
    if (fx && near && !this.hidden) this.emit(dt, fx);
  }
  private emit(dt: number, fx: Fx) {
    const c = this.car, D = this.v.design, s = Math.sin(this.h), k = Math.cos(this.h), wet = !!c.track.def.wet, th = c.track.def.theme, sp = c.speed, sliding = !c.air && (c.drift !== 0 || (c.braking && sp > 26 && Math.abs(c.ay) > 24)), loose = !c.air && (c.off || (c.rough && th !== "city" && th !== "coast")); this.smoke += dt * (sliding ? 34 : loose || wet ? 24 : 0) * clamp(sp / 26) * fx.amount; const dc = { city: [0.4, 0.42, 0.48], mountain: [0.42, 0.34, 0.25], desert: [0.78, 0.47, 0.29], coast: [0.7, 0.62, 0.46] }[th];
    for (let g = 0; g < 2; g++) { const sx = g ? 1 : -1, lx = sx * (D.W - 0.14), wx = this.x + k * lx + s * D.wz[1], wz = this.z - s * lx + k * D.wz[1], wy = c.path.ground(c.u, c.lat) + 0.03; if (sliding && !loose) fx.skids.mark(c.id + "" + g, wx, wy, wz, this.h, D.tw * 0.5, clamp(0.25 + c.beta) * 0.62); else if (loose) fx.skids.mark(c.id + "" + g, wx, wy, wz, this.h, D.tw * 0.5, 0.2); else fx.skids.lift(c.id + "" + g);
      if (this.smoke > 1) { this.smoke -= 0.5; if (loose) fx.soft.add(wx, wy + 0.2, wz, c.vx * 0.25 + (Math.random() - 0.5) * 2, 1 + Math.random() * 1.4, c.vz * 0.25 + (Math.random() - 0.5) * 2, 0.7, 1.1, dc[0], dc[1], dc[2], 0.34, 1.4, -0.2, 3.4); else if (wet) fx.soft.add(wx, wy + 0.15, wz, c.vx * 0.45 + (Math.random() - 0.5) * 2, 1.4 + Math.random(), c.vz * 0.45 + (Math.random() - 0.5) * 2, 0.45, 0.5 + (sliding ? 0.5 : 0), 0.36, 0.38, 0.47, sliding ? 0.24 : 0.1, 1.4, 1.5, 4.2); else if (sliding) fx.soft.add(wx, wy + 0.15, wz, c.vx * 0.2 + (Math.random() - 0.5) * 1.6, 0.7 + Math.random(), c.vz * 0.2 + (Math.random() - 0.5) * 1.6, 0.6, 1.25, 0.82, 0.82, 0.85, 0.27, 1.5, -0.35, 3.2); } }
    if (c.boosting && Math.random() < dt * 40) { const f = this.flames[Math.floor(Math.random() * this.flames.length)].position; fx.hot.add(this.x + k * f.x + s * (f.z - 0.6), this.y + f.y, this.z - s * f.x + k * (f.z - 0.6), c.vx * 0.55 + (Math.random() - 0.5) * 3, Math.random() * 1.5, c.vz * 0.55 + (Math.random() - 0.5) * 3, 0.04, 0.3, 3, 4, 9, 1, 0.5, 1, 0); }
    if (c.hit > 0.24 && c.hitSide) { const lx = -c.hitSide * D.W; fx.sparks(this.x + k * lx, this.y + 0.5, this.z - s * lx, c.vx, c.vz, c.hit > 0.5 ? 5 : 2); }
  }
  dispose() { this.v.root.traverse((o: any) => /Plane|Cylinder/.test(o.geometry?.type) && o.geometry.dispose()); this.v.dispose(); this.v.root.removeFromParent(); }
}
