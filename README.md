# SLIPLIGHT

An original 3D arcade racing game that runs in the browser, on computers and phones. Made by Zain Ali Arif.

**Play:** https://sliplight-racing.vercel.app

- 4 tracks (rainy night city, mountain sunset, desert canyon, coast), each also reversed, each with a shortcut
- 6 cars with their own feel, paint, rims, stripes, plates and parts
- Career with 12 events, quick race, time trial with ghost, drift, elimination, daily challenge, two-player split screen
- Replay, photo mode, 18 awards, keyboard (keys can be changed), gamepad and touch controls
- Works offline after the first visit. Progress is saved on the device

## Run it

```
npm install
npm run dev          # development server
npm run build        # website in dist/
npm run build:itch   # itch.io version in dist-itch/
```

`node tools/ai-races.mjs` runs 24 computer-only races and reports stuck cars.

## Built with

TypeScript, Three.js and Vite. Cars, tracks, textures, sounds and music are made by the code in this repository. No outside models, pictures or recordings are used. The typeface is Archivo (SIL Open Font License).
