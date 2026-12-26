import { save } from "./save.ts";
import type { Input } from "../sim/car.ts";

/** auto: automatic gas may work here. look: how far the camera was dragged since the last frame. */ export const flow = { auto: true }, look = { dx: 0, dy: 0 };
const down = new Set<string>(), hits: string[] = []; export const touch = { steer: 0, gas: 0, brake: 0, hand: false, nitro: false, used: false }; let capture: ((c: string) => void) | null = null; export let lastDevice: "keys" | "pad" | "touch" = "keys";
export const askKey = (f: (c: string) => void) => { capture = f; };
addEventListener("keydown", (e) => { if (capture) { e.preventDefault(); const f = capture; capture = null; f(e.code); return; } const typing = (e.target as HTMLElement)?.tagName === "INPUT"; if (typing && e.code !== "Escape") return; if (!e.repeat) hits.push(e.code); down.add(e.code); lastDevice = "keys"; if (playing && (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code))) e.preventDefault(); });
addEventListener("keyup", (e) => down.delete(e.code)); addEventListener("blur", () => down.clear());
let playing = false; export const setPlaying = (v: boolean) => { playing = v; if (!v) down.clear(); };
const ALT: Record<string, string> = { gas: "ArrowUp", brake: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", hand: "KeyX", nitro: "ShiftRight" }, P2: Record<string, string[]> = { gas: ["ArrowUp"], brake: ["ArrowDown"], left: ["ArrowLeft"], right: ["ArrowRight"], hand: ["ControlRight", "Numpad0", "Slash"], nitro: ["ShiftRight", "Enter", "NumpadEnter"] };
const held = (a: string, who: number, split: boolean) => (who === 1 ? P2[a].some((k) => down.has(k)) : down.has(save.set.keys[a]) || (!split && down.has(ALT[a])));
const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88); let prev: boolean[][] = [];
export const pads = () => { try { return [...navigator.getGamepads()].filter((p) => p && p.connected && p.buttons.length > 9); } catch { return []; } };
/** Fills the input of one player from keyboard, gamepad and touch. */
export function read(who: number, split: boolean, o: Input) {
  const b = (a: string) => held(a, who, split); o.steer = (b("right") ? 1 : 0) - (b("left") ? 1 : 0); o.gas = b("gas") ? 1 : 0; o.brake = b("brake") ? 1 : 0; o.hand = b("hand"); o.nitro = b("nitro");
  const ps = pads(), p = split ? (ps.length > 1 ? ps[who] : who === 1 ? ps[0] : null) : ps[0]; if (p) { const x = dead(p.axes[0] ?? 0) + (p.buttons[15]?.pressed ? 1 : 0) - (p.buttons[14]?.pressed ? 1 : 0); if (x) o.steer = Math.max(-1, Math.min(1, Math.sign(x) * Math.abs(x) ** 1.35)); o.gas = Math.max(o.gas, p.buttons[7]?.value ?? 0); o.brake = Math.max(o.brake, p.buttons[6]?.value ?? 0); o.hand ||= !!(p.buttons[1]?.pressed || p.buttons[5]?.pressed); o.nitro ||= !!(p.buttons[0]?.pressed); if (x || p.buttons.some((q) => q.pressed)) lastDevice = "pad"; }
  if (who === 0 && touch.used) { if (touch.steer) o.steer = touch.steer; o.gas = Math.max(o.gas, touch.gas); o.brake = Math.max(o.brake, touch.brake); o.hand ||= touch.hand; o.nitro ||= touch.nitro; lastDevice = "touch"; }
  if (who === 0 && save.set.autoGas && flow.auto && !split && o.brake < 0.1) o.gas = 1; return o;
}
/** One-time presses since the last frame, already translated to action names. */
export function presses() { const k = save.set.keys, out = hits.splice(0).map((c) => Object.keys(k).find((a) => ["cam", "reset", "look", "pause"].includes(a) && k[a] === c) ?? c), ps = pads(); ps.forEach((p, i) => { const was = prev[i] ?? []; const now = p.buttons.map((b) => b.pressed); const m: Record<number, string> = { 9: "pause", 3: "cam", 8: "reset", 0: "PadA", 1: "PadB", 12: "PadUp", 13: "PadDown", 14: "PadLeft", 15: "PadRight" }; for (const n of Object.keys(m)) if (now[+n] && !was[+n]) out.push(m[+n]); prev[i] = now; }); return out; }
export const lookBack = () => down.has(save.set.keys.look) || pads().some((p) => p.buttons[11]?.pressed || p.buttons[4]?.pressed);
export function rumble(k: number, ms: number) { if (!save.set.vibrate) return; for (const p of pads()) (p as any).vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * 0.7) }).catch?.(() => {}); if (touch.used && k > 0.35) navigator.vibrate?.(Math.min(60, ms)); }
/** Tilt steering. iPhones ask for permission, so this runs from a tap. */
export async function startTilt() { const D = window.DeviceOrientationEvent as any; if (!D) return false; if (D.requestPermission) { try { if ((await D.requestPermission()) !== "granted") return false; } catch { return false; } } addEventListener("deviceorientation", (e) => { if (save.set.touch !== "tilt") return; const o = (screen.orientation?.angle ?? (window as any).orientation ?? 90) as number, v = o === 90 ? e.beta : o === 270 || o === -90 ? -e.beta : e.gamma; touch.steer = Math.max(-1, Math.min(1, (v ?? 0) / 24)); if (Math.abs(touch.steer) < 0.07) touch.steer = 0; touch.used = true; }); return true; }
