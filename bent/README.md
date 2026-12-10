# A neural network is just bent lines

A short, hands-on explorable. You try to copy a curve with a straight line, then with bends, and end up seeing
that a small neural network is exactly "a line plus a few bends added together" and that *learning* is nudging those bends.

## Run it
No build step. Serve the folder (ES modules do not load from `file://`):

    python3 -m http.server 8124      # then open http://localhost:8124

Tests:

    node test/model.test.mjs                       # maths: 14 checks
    node test/sound.test.mjs http://localhost:8124 # renders every sound offline: audible, quiet, short
    node test/play.mjs http://localhost:8124 shots # Playwright playthrough at 4 screen sizes (needs `playwright`)

## The seven steps
1. **A line** - drag a line onto a wave. Even the best line only scores about 60%.
2. **A neuron** - build one, one operation at a time: multiply by a weight, add a bias, cut off the negatives. Its picture is a bend.
3. **One neuron** - copy a dotted corner. Two guide rings show where to drag the white dot (slide) and the orange dot (pull); they snap when close.
4. **Many neurons** - every neuron is one corner of the curve. Drag the two ends, then press + Neuron and drag each new corner onto the dotted curve (green rings). Dragging a corner moves only that corner: the game solves the line and the amounts behind the scenes (a small linear system, `setVertices` in `model.js`). About five corners reach 85%. **Tune all** puts every corner on the curve at once.
5. **Inside** - the same picture is a neural network: x goes into every neuron, y is the sum of the bends plus the line. Tap a neuron to switch it off.
6. **Learning** - press Learn and watch the computer nudge every knob (Adam on mean squared error).
7. **Sandbox** - draw any curve, change the number of neurons, save a picture.

## Hint button and Undo
Every step has a Hint button (top left). Its text depends on what you have done so far, with **Show me** (a moving finger or a pointer) and a button that does just the next step. Steps 1, 3 and 4 also have **Undo** for every drag, add and tune. It also gently pulses after 18 s without any input.

## The idea in one line
`y = line(x) + bend1(x) + bend2(x) + ...`, where `bend(x) = v * neuron(x)` and `neuron(x) = max(0, w * x + b)`.
That is one ReLU neuron: multiply, add, cut off the negatives. A 1-N-1 ReLU network with a straight-line skip connection is exactly this sum.
(Here w is fixed to +1 or -1 and v sets how steep the bend is, which draws the same family of curves.)

## Files
- `src/model.js` - the maths (model, scoring, training). No DOM, unit tested.
- `src/plot.js`, `src/net.js` - the curve view and the network diagram (canvas 2D).
- `src/main.js` - scenes and input.
- `src/sound.js` - a few calm, very short, dry interface sounds (soft click, small pop, low thup, quiet swish) made with WebAudio. No music, no audio files. Silent while dragging and while learning.

## Input and accessibility
Pointer events (mouse, touch, pen). Keyboard fallback: click the plot, `[` / `]` pick a handle, arrow keys move it.
Mute is remembered. Reduced-motion is respected.

## Honest limits
- It teaches one thing (1-D function fitting with ReLU bends). Real networks work in many dimensions; that is said, not shown.
- In step 4 you place corners and the game works out the amounts; only step 6 is real learning by nudging.
- The sounds are checked numerically (level, length, silence while dragging) but nobody has listened to them yet, and touch feel was not tested by a human; frame rate was measured only in headless Chromium.
- Match score = 100 x (1 - rmse / sd(target)). It is a teaching number, not a benchmark.

## Credits
Font: Bricolage Grotesque (SIL OFL, see `vendor/fonts/OFL.txt`). Design principles from Nicky Case's
"Explorable Explanations"; inspired by the spirit of PAIR Explorables, MLU-Explain and TensorFlow Playground. No code copied.
