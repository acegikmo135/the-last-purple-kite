# Three Rules Make a Flock

Live version: https://three-rules-make-a-flock.vercel.app/

A short, playable explorable. A flock of fish looks like it has a leader and a plan, but it has neither:
each fish follows just **three tiny rules**. You switch them on one at a time and watch a crowd of dots become a living flock.

1. **Don't crash** (separation): steer away from fish that are too close
2. **Swim the same way** (alignment): steer toward your neighbours' average heading
3. **Stay close** (cohesion): steer toward your neighbours' average position

It is a simplification of how real animals flock (the classic "boids" model).

## Run it

You need Python 3 (any recent version). Nothing to install, nothing to build.

Plain HTML + CSS + JavaScript (ES modules), no build step. Browsers block ES modules from `file://`, so serve the folder:

```bash
cd three-rules-flock
python3 -m http.server 8123      # then open http://localhost:8123
```

Deploy: upload this folder to any static host (Vercel, Netlify, GitHub Pages, itch.io...).
Dev shortcut: `?skip&scene=3` jumps straight into a scene (0-6) without the start screen or sound.

## Tests (optional)

```bash
node test/sim.test.mjs                          # checks the three rules (Node 18+)
npm install playwright                         # one time, only for the next test
node test/play.mjs http://localhost:8123 shots # plays the whole thing at 4 screen sizes (server must be running)
```

## Files

| File | What it does |
|------|--------------|
| `src/sim.js` | The three rules, the spatial grid, shark fear. Pure maths, no DOM, seedable. |
| `src/draw.js` | Everything you see, drawn in code on a Canvas 2D (fish, shark, sea, teaching diagrams). |
| `src/scenes.js` | The six lessons + the end card. Each teaches one thing. |
| `src/ui.js` | Caption, rule switch, buttons, sandbox panel (inline SVG icons). |
| `src/audio.js` | Howler.js wrapper: pitch changes on repeats, fades between scenes, mute (remembered). |
| `src/main.js` | Input (touch, mouse, pen, arrow keys), the loop, quality fallback, "save my flock" picture. |
| `tools/make-sounds.mjs` | Renders `sounds/*.wav` from plain maths. Self-made: no samples, no AI audio. |
| `test/sim.test.mjs` | Unit tests for the rules. `node test/sim.test.mjs` |
| `test/play.mjs` | Plays the whole game at four screen sizes with Playwright. |
| `vendor/` | GSAP 3.15.1, Howler.js 2.2.4 and the Bricolage Grotesque font (SIL OFL, see `vendor/fonts/OFL.txt`). Pinned, so it works offline. |

## The six scenes
1. **Touch the sea**: fish drift randomly; touching scares them (the hook).
2. **Rule 1**: a packed clump, flip the switch, fish spread out evenly.
3. **Rule 2**: random directions, flip the switch, they swim in streams.
4. **Rule 3**: flip the switch and it becomes a flock ("Flock!"). Leaders: zero.
5. **The shark**: your finger is a shark; herd the flock through three rings.
6. **Sandbox**: sliders for each rule, shark size, fish count, presets, colours, and *save my flock* as a picture.

## Accessibility and mobile
Pointer Events (touch, mouse, pen, multi-touch = several sharks), 44px+ targets, no hover-only controls, safe-area insets,
reflowing layout (phones: bottom sheet; wide landscape: side panel). Keyboard: Tab / Enter / Space, arrow keys steer a shark.
`prefers-reduced-motion` calms the sea. Nothing relies on colour or sound alone. An aria-live region announces key events.

## Credits
Everything (art, sounds, code) is made for this project. Libraries: GSAP (gsap.com, standard free licence), Howler.js (MIT).

## Look and feel
- One dark sea, one typeface (Bricolage Grotesque), no outlines or glossy buttons. Buttons carry words, not only icons.
- Each rule has its own colour and keeps it everywhere: violet = don't crash, amber = same way, aqua = stay close.
  The switch, the diagram around the selected fish, and the sandbox slider all match.
- Red is used for one thing only: the shark (and the ring that shows how far its scare reaches).
- Fish are light on a dark sea so they are easy to see. The rare bigger fish are orange.
