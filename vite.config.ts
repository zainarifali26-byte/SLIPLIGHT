import { defineConfig, type Plugin } from "vite";
import { readdirSync } from "node:fs";
// Writes sw.js with the list of every built file, so the whole game is stored on the first visit and then runs without internet.
function offline(): Plugin {
  return { name: "sliplight-offline", apply: "build", generateBundle(_, bundle) {
    const built = Object.keys(bundle).filter((f) => !f.endsWith(".map") && !/\.woff$/.test(f) && !/vietnamese|latin-ext/.test(f)), pub = readdirSync("public").filter((f) => !/^(og\.jpg|robots\.txt)/.test(f)), assets = ["/", ...new Set([...built, ...pub].filter((f) => f !== "index.html"))].map((f) => (f === "/" ? f : `/${f}`));
    this.emitFile({ type: "asset", fileName: "sw.js", source: `const CACHE = "sliplight-${Date.now().toString(36)}", ASSETS = ${JSON.stringify(assets)};
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("sliplight-") && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => { const r = e.request; if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (r.mode === "navigate") return e.respondWith(fetch(r).then((s) => { if (s.ok) { const c = s.clone(); caches.open(CACHE).then((x) => x.put("/", c)); } return s; }).catch(() => caches.match("/", { ignoreVary: true })));
  e.respondWith(caches.match(r, { ignoreVary: true }).then((h) => h || fetch(r))); });` });
  } };
}
export default defineConfig(({ mode }) => ({ base: mode === "itch" ? "./" : "/", plugins: mode === "production" ? [offline()] : [], server: { port: 5231 }, build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, outDir: mode === "itch" ? "dist-itch" : "dist" } }));
