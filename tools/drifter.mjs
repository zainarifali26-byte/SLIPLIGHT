// A decent drift player: 0.13 s reaction, starts slides in corners, steers softly to stay near the middle, lets go on straights.
import { Race } from "../src/sim/race.ts"; import { clamp, wrapPi } from "../src/core/math.ts";
for (const car of ["pico", "brute"]) for (const track of ["neon", "ridge", "mesa", "azure"]) { const R = new Race({ track, mode: "drift", level: 0, rivals: 0, seed: 5, players: [{ car, name: "H" }] }), c = R.cars[0], q = []; let hits = 0, was = 0, n = 0, dr = 0, ld = 0, st = 0;
  while (!c.done && n++ < 60 * 120) { const i = R.inputs[0], p = c.path, v = c.speed, k = p.val(p.k, c.u + v * 0.3 / p.step), kl = p.val(p.k, c.u + v * 0.75 / p.step), a = p.at(c.u + (8 + v * 0.5) / p.step, 0), e = -wrapPi(Math.atan2(a.x - c.x, a.z - c.z) - (c.drift ? Math.atan2(c.vx, c.vz) : c.h)); q.push(e); const s = q.length > 8 ? q.shift() : 0;
    const lim = p === R.track.main ? R.track.line.v[Math.floor(p.i(c.u + v * 0.6 / p.step))] : 50; i.gas = 1; i.brake = !c.drift && v > lim * 1.1 ? 1 : 0; if (i.brake) i.gas = 0; i.hand = false;
    if (!c.drift) { i.steer = clamp(s * 5, -1, 1); if (Math.abs(k) > 0.0045 && v > 18) { i.hand = true; i.steer = Math.sign(k); i.gas = 1; i.brake = 0; } }
    else { i.steer = clamp(s * 3.2, -1, 1); if (Math.abs(kl) < 0.002 && Math.abs(k) < 0.002) i.gas = 0; }
    R.step(1 / 60); if (c.hit > 0.32 && was < 0.1) { hits++; if (process.env.V) console.log((n/60).toFixed(1), 'v', c.speed.toFixed(0), 'side', Math.sign(c.lat), 'k', (k*1000).toFixed(1), 'wasDrift', ld, 'short', c.onShort); } if (c.drift) ld = c.drift + ' ' + (n/60).toFixed(1); was = c.hit; if (c.drift) dr++; }
  console.log(car, track, "score", R.score[0], "sliding", (dr / 60).toFixed(0) + "s", "lost", hits); }
