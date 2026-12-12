# A Neural Network Is Just Bent Lines

A small, hands-on web page that shows what a neural network really is: **a straight line plus a few bends added together**.
You try to copy a wave with a straight line, then add bends, and watch the computer learn by nudging them. Works on phones.

Live version: https://bent-lines.vercel.app/

## What you do in it (7 steps)

1. **A line** - drag a straight line onto a wave. Even the best line only matches about 60%.
2. **A neuron** - build one piece by piece: multiply, add, cut off the negatives. Its picture is a bend.
3. **One neuron** - drag one bend onto a dotted corner. Two guide rings show where to drag.
4. **Many neurons** - each neuron is one corner of the curve. Add corners until the curve looks smooth. "Tune all" snaps every corner onto the target.
5. **Inside** - the same picture drawn as a neural network. Tap a neuron to switch it off and see what it did.
6. **Learning** - press Learn and watch the computer nudge every knob until the curve fits.
7. **Sandbox** - draw any curve you like, pick how many neurons, and save a picture.

Every step has a **Hint** button. Steps 1, 3 and 4 also have **Undo**.

## The whole idea in one line

```
y = line(x) + bend1(x) + bend2(x) + ...
neuron(x) = max(0, w * x + b)      (multiply, add, cut off the negatives)
bend(x)   = v * neuron(x)
```

That is exactly a small neural network with one hidden layer of ReLU neurons.

## Run it on your computer

You need Python 3 (any recent version). There is nothing to install and nothing to build.

```bash
cd bent-lines
python3 -m http.server 8124
```

Now open http://localhost:8124 in your browser.
(Opening `index.html` by double-click will not work, because browsers block JavaScript modules on `file://`.)

## Run the tests (optional)

```bash
node test/model.test.mjs                         # checks the maths (needs Node 18+)
node test/sound.test.mjs http://localhost:8124   # checks every sound is quiet and short
npm install playwright                           # one time, only for the next test
node test/play.mjs http://localhost:8124 shots   # plays the whole thing at 4 screen sizes
```

The last two tests need the server above to be running.

## Put it online (free)

It is plain HTML/CSS/JS, so any static host works. On GitHub Pages: Settings -> Pages -> branch `main`, folder `/ (root)`.
On Vercel or Netlify: import the repo, leave the build command empty.

## What is in each file

| File | What it is |
| --- | --- |
| `index.html` | The page skeleton. |
| `style.css` | All the look and layout. |
| `src/main.js` | The seven steps, buttons, hints and undo. Start reading here. |
| `src/model.js` | The maths: the curve model, the score and the learning (Adam). No page code, so it is easy to test. |
| `src/plot.js` | Draws the curve and the handles. |
| `src/net.js` | Draws the little network diagram. |
| `src/sound.js` | A few quiet sounds made in code (no audio files). |
| `test/` | Maths tests, a sound check and a full playthrough in a real browser. |
| `vendor/fonts/` | The font (Bricolage Grotesque, SIL Open Font License). |

## Keyboard and accessibility

Mouse, touch and pen all work. With a keyboard: click the plot, `[` and `]` pick a handle, arrow keys move it.
Mute is remembered. Reduced motion is respected.

## Honest limits

- It teaches one thing: fitting a curve in one dimension. Real networks work in many dimensions; that is said, not shown.
- In step 4 you place the corners and the game works out the amounts behind the scenes. Only step 6 is real learning.
- The match score is `100 x (1 - rmse / sd(target))`. It is a teaching number, not a benchmark.
- Tested in a headless browser with simulated touches. Sounds are checked by numbers only; nobody has listened to them.

## Credits

Font: Bricolage Grotesque (SIL OFL, see `vendor/fonts/OFL.txt`). Design ideas from Nicky Case's *Explorable Explanations*;
inspired by PAIR Explorables, MLU-Explain and TensorFlow Playground. No code was copied.
