/** The game always plays sideways. When a phone is held upright the whole page is turned by a quarter, so nobody has to change a phone setting. */
export const scr = { w: innerWidth, h: innerHeight, turn: false, phone: matchMedia("(pointer: coarse)").matches };
const tell: (() => void)[] = []; export const onScreen = (f: () => void) => { tell.push(f); };
function measure() {
  const W = innerWidth, H = innerHeight, c = document.documentElement.classList; scr.turn = scr.phone && H > W; scr.w = scr.turn ? H : W; scr.h = scr.turn ? W : H;
  const s = document.documentElement.style; s.setProperty("--vw", scr.w / 100 + "px"); s.setProperty("--vh", scr.h / 100 + "px"); s.setProperty("--shift", W + "px");
  c.toggle("turn", scr.turn); c.toggle("short", scr.h <= 520); c.toggle("w10", scr.w <= 1000); c.toggle("w6", scr.w <= 640); c.toggle("x1", scr.w >= 1640 && scr.h >= 860); c.toggle("x2", scr.w >= 2200 && scr.h >= 1200); c.toggle("x3", scr.w >= 3200 && scr.h >= 1700); tell.forEach((f) => f());
}
measure(); addEventListener("resize", measure); screen.orientation?.addEventListener?.("change", () => setTimeout(measure, 120));
/** Pointer position as the player sees it. */
export const at = (e: { clientX: number; clientY: number }) => (scr.turn ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
/** First tap on a phone: full screen, and the phone turns the picture itself where the browser allows it (Android). iPhones keep the turned page. */
export async function fullscreen() { const d = document.documentElement; try { if (!document.fullscreenElement) await d.requestFullscreen?.({ navigationUI: "hide" }); } catch { /* not allowed here */ } try { await (screen.orientation as any)?.lock?.("landscape"); } catch { /* the page stays turned instead */ } }
if (scr.phone) addEventListener("pointerup", () => { if (!document.fullscreenElement) fullscreen(); }, { passive: true });
