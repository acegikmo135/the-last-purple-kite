# The Last Purple Kite

A silly, playable explorable about how rare things can vanish when AI keeps learning from AI-made content.
Plain HTML + CSS + JavaScript, no build step, no backend, no AI API.

## Run

Open `index.html` in a browser, or serve the folder: `python3 -m http.server` and visit http://localhost:8000.

## Files

| File | What it does |
|------|--------------|
| `js/sim.js` | The simulation. `nextSky(sky, realSky, realCount)` is the whole rule. Never rigged. |
| `js/util.js` | Random helpers, tiny tween engine, particles (confetti, splats, hearts). |
| `js/art.js` | All art drawn in code: kites, Pip, Copybot, lever, beach. |
| `js/sound.js` | All sound synthesized with WebAudio (no audio files). Mute button saved in localStorage. |
| `js/machine.js` | Copybot + board + lever + histogram, shared by scenes 3-6. |
| `js/game.js` | UI buttons, the 6 scenes + end card, input, main loop. |

## Scenes
1. Meet Pip - drag him around  2. You are the AI - memorize 30 kites, spray them back
3. Copybot takes over - pull the lever  4. Pip is gone - purple does not return
5. Save Pip - add real kites, survive 30 generations  6. Sandbox - design your own rare kite

The end card says this is a simplification of how real AI training works.
