# A neural network is just bent lines

A short, hands-on explorable. You try to copy a curve with a straight line, then with bends, and end up seeing
that a small neural network is exactly "a line plus a few bends added together" and that *learning* is nudging those bends.

## Run it
No build step. Serve the folder (ES modules do not load from `file://`):

    python3 -m http.server 8124      # then open http://localhost:8124

Tests:

    node test/model.test.mjs                       # maths: 10 checks
    node test/play.mjs http://localhost:8124 shots # Playwright playthrough at 4 screen sizes (needs `playwright`)

## The six steps
1. **A line** - drag a line onto a wave. Even the best line only scores about 60%.
2. **One bend** - add a single bend. The score goes up.
3. **Many bends** - build a smooth curve by hand.
4. **Inside** - the same picture is a tiny network. Tap a bend in the diagram to switch it off.
5. **Learning** - press Learn and watch the computer nudge every bend (Adam on mean squared error).
6. **Sandbox** - draw any curve, change the number of bends, save a picture.

## The idea in one line
`y = line(x) + bend1(x) + bend2(x) + ...`, where a bend is `v * max(0, side * (x - where))`.
That is one ReLU neuron. A 1-N-1 ReLU network with a straight-line skip connection is exactly this sum.

## Files
- `src/model.js` - the maths (model, scoring, training). No DOM, unit tested.
- `src/plot.js`, `src/net.js` - the curve view and the network diagram (canvas 2D).
- `src/main.js` - scenes and input. `src/sound.js` - synthesised WebAudio sounds, no audio files.

## Input and accessibility
Pointer events (mouse, touch, pen). Keyboard fallback: click the plot, `[` / `]` pick a handle, arrow keys move it.
Mute is remembered. Reduced-motion is respected.

## Honest limits
- It teaches one thing (1-D function fitting with ReLU bends). Real networks work in many dimensions; that is said, not shown.
- Sound and touch feel were not tested by a human; frame rate was measured only in headless Chromium.
- Match score = 100 x (1 - rmse / sd(target)). It is a teaching number, not a benchmark.

## Credits
Font: Bricolage Grotesque (SIL OFL, see `vendor/fonts/OFL.txt`). Design principles from Nicky Case's
"Explorable Explanations"; inspired by the spirit of PAIR Explorables, MLU-Explain and TensorFlow Playground. No code copied.
