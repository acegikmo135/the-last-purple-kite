# The Last Purple Kite

A silly, playable explorable about how rare things can vanish when AI keeps learning from AI-made content.
Vite + plain JavaScript, PixiJS v8 (graphics), GSAP (animation), Howler.js (audio). Static site: no backend, no AI API.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ (relative paths, host anywhere)
```

## Files

| File | What it does |
|------|--------------|
| `src/sim.js` | The simulation. `nextSky(sky, realSky, realCount)` is the whole rule. Never rigged. |
| `src/gfx.js` | Tiny canvas-style API (`save`, `translate`, `arc`, `fill`...) on top of Pixi Graphics/Text. |
| `src/art.js` | All art drawn in code: kites, Pip, Copybot, lever, beach. No image files. |
| `src/machine.js` | Copybot + board + lever + histogram, shared by scenes 3-6. |
| `src/game.js` | Pixi app, UI buttons, the 6 scenes + end card, input, main loop. |
| `src/util.js` | Random helpers, GSAP tween wrapper, particles (confetti, splats, hearts). |
| `src/sound.js` | Howler playback: pitch changes on repeats, fades between scenes, mute. |
| `tools/make-sounds.mjs` | Renders `public/sounds/*.wav` from plain maths (`npm run sounds`). Self-made, no AI audio. |

## Scenes
1. Meet Pip - drag him around  2. You are the AI - memorize 30 kites, spray them back
3. Copybot takes over - pull the lever  4. Pip is gone - purple does not return
5. Save Pip - add real kites, survive 30 generations  6. Sandbox - design your own rare kite

The end card says this is a simplification of how real AI training works.
