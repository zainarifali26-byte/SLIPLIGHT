import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "./core/screen.ts";
import "./ui/style.css";
import { scr } from "./core/screen.ts";
import { save } from "./core/save.ts";
import { sound } from "./core/audio.ts";
import { Game } from "./game.ts";
import { Ui } from "./ui/ui.ts";
import { buildTrack } from "./track/tracks.ts";

const boot = document.querySelector("#boot") as HTMLElement, bar = boot.querySelector("i"), msg = document.querySelector("#bootm"), step = (p: number, t: string) => { bar.style.transform = `scaleX(${p})`; msg.textContent = t; return new Promise<void>((f) => setTimeout(f, 30)); };
async function main() {
  await step(0.15, "Loading the lettering"); await Promise.race([Promise.all(["700 40px 'Barlow Condensed'", "italic 800 40px 'Barlow Condensed'", "600 20px Barlow"].map((f) => document.fonts.load(f))), new Promise((f) => setTimeout(f, 2500))]);
  await step(0.4, "Opening the garage"); let g: Game; try { g = new Game(document.querySelector("#game")); } catch (e) { console.error(e); msg.textContent = "This browser cannot show 3D graphics (WebGL 2). Please try a current Chrome, Edge, Firefox or Safari."; return; }
  const ui = new Ui(g); await step(0.7, "Drawing the maps"); for (const t of ["neon", "ridge", "mesa", "azure"]) { buildTrack(t); await step(0.7 + 0.07 * ["neon", "ridge", "mesa", "azure"].indexOf(t), "Drawing the maps"); }
  ui.menu(); g.stage.update(0.016, scr.w / scr.h, true); requestAnimationFrame(g.loop); await step(1, "Ready"); boot.classList.add("off"); setTimeout(() => boot.remove(), 500); sound.level = 0; const q = new URLSearchParams(location.search); if (import.meta.env.DEV || q.has("debug")) Object.assign(window, { G: g, UI: ui, SAVE: save }); (window as any).ok = true;
  if (import.meta.env.MODE === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {}); addEventListener("contextmenu", (e) => { if (g.state !== "menu") e.preventDefault(); }); document.addEventListener("gesturestart", (e) => e.preventDefault());
}
main();
