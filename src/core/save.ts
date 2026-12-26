import { CARS } from "../sim/car.ts";
import type { Look } from "../view/carmesh.ts";

export interface Settings { quality: "auto" | "low" | "med" | "high" | "ultra"; sound: number; music: number; cam: number; units: "kmh" | "mph"; touch: "buttons" | "wheel" | "tilt"; autoGas: boolean; assistSteer: boolean; assistBrake: boolean; calm: boolean; vibrate: boolean; fps: boolean; keys: Record<string, string> }
export interface Cheats { nitro: boolean; speed: boolean; auto: boolean; ghost: boolean }
export interface Save { v: number; name: string; coins: number; owned: string[]; car: string; looks: Record<string, Look>; tune: Record<string, { engine: number; tyres: number; nitro: number }>; stars: Record<string, number>; best: Record<string, number>; driftBest: Record<string, number>; ach: Record<string, number>; stats: Record<string, number>; set: Settings; owner: boolean; cheats: Cheats; tut: boolean; daily: { day: string; done: boolean; streak: number }; roam: { done: Record<string, number>; tokens: Record<string, number>; hour: "day" | "sunset" | "night" }; paid: Record<string, number> }
export const KEYS: Record<string, string> = { gas: "KeyW", brake: "KeyS", left: "KeyA", right: "KeyD", hand: "Space", nitro: "ShiftLeft", cam: "KeyC", reset: "KeyR", look: "KeyB", pause: "Escape" };
export const PAINTS: Record<string, string> = { pico: "#d4311c", corsair: "#eceeee", brute: "#14171c", vireo: "#b7e000", halide: "#7d93ab", seraph: "#f08c00", kite: "#ff5a1f", oryx: "#8fb3c9", marram: "#6f7d4e", nocturne: "#12352c", aphelion: "#e6ebee", perigee: "#0b3bd1" };
const RIMS: Record<string, string> = { pico: "five", corsair: "multi", brute: "deep", vireo: "twin", halide: "aero", seraph: "blade", kite: "twin", oryx: "wire", marram: "deep", nocturne: "turbine", aphelion: "blade", perigee: "aero" };
export const baseLook = (id: string): Look => ({ paint: PAINTS[id], finish: id === "nocturne" || id === "oryx" ? "metal" : id === "marram" ? "matte" : "gloss", rims: RIMS[id], rimColor: id === "marram" ? "#24272c" : id === "perigee" ? "#b98a3c" : "#cfd4da", stripe: id === "brute" ? "twin" : id === "corsair" ? "side" : id === "kite" ? "offset" : id === "perigee" ? "slash" : "", stripeColor: id === "brute" || id === "perigee" ? "#e9e9e4" : id === "kite" ? "#14171c" : "#d33a1c", neon: "", plate: "SLP 26" });
const KEY = "sliplight.save.1";
const touch = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
const fresh = (): Save => ({ v: 1, name: "You", coins: 1500, owned: ["pico"], car: "pico", looks: Object.fromEntries(CARS.map((c) => [c.id, baseLook(c.id)])), tune: Object.fromEntries(CARS.map((c) => [c.id, { engine: 0, tyres: 0, nitro: 0 }])), stars: {}, best: {}, driftBest: {}, ach: {}, stats: {}, owner: false, cheats: { nitro: false, speed: false, auto: false, ghost: false }, tut: false, daily: { day: "", done: false, streak: 0 }, roam: { done: {}, tokens: {}, hour: "day" }, paid: {},
  set: { quality: "auto", sound: 0.8, music: 0.55, cam: 0, units: "kmh", touch: "buttons", autoGas: touch, assistSteer: touch, assistBrake: false, calm: typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches, vibrate: true, fps: false, keys: { ...KEYS } } });
const merge = (a: any, b: any): any => { if (!b || typeof b !== "object" || Array.isArray(a)) return b ?? a; const o = { ...a }; for (const k of Object.keys(b)) o[k] = a[k] && typeof a[k] === "object" && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return o; };
function read(): Save { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) return merge(fresh(), s); } catch { /* first visit or private window */ } return fresh(); }
export let save: Save = read();
export function commit() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage is off: play on without saving */ } }
export function wipe() { save = fresh(); try { for (const k of Object.keys(localStorage)) if (k.startsWith("sliplight.")) localStorage.removeItem(k); } catch { /* nothing stored */ } }
export const stat = (k: string, n = 1) => { save.stats[k] = (save.stats[k] ?? 0) + n; };
export const stars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
/** Ghost laps: 12 positions a second, stored as whole centimetres. */
export function saveGhost(k: string, car: string, d: number[]) { try { localStorage.setItem("sliplight.ghost." + k, JSON.stringify({ car, d: d.map((v) => Math.round(v * 100)) })); } catch { /* full */ } }
export function loadGhost(k: string): { car: string; d: number[] } | null { try { const g = JSON.parse(localStorage.getItem("sliplight.ghost." + k)); return g ? { car: g.car, d: g.d.map((v: number) => v / 100) } : null; } catch { return null; } }
