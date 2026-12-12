# Pictures Are Just Numbers

A small, hands-on web page that shows how a phone or computer stores **pictures and videos as numbers** (0s and 1s).
You start with one switch and finish by reading the numbers of a real picture. Works on phones.

Live version: https://pictures-are-numbers.vercel.app/

## What you do in it (7 steps)

1. **Switches** - flip 8 switches to make the numbers 5, 37 and 255. One switch is a *bit*. Eight make a *byte*.
2. **Colour** - mix yellow, teal and orange with three sliders. A colour is just three bytes: red, green, blue.
3. **Picture** - paint a heart on an 8 x 8 grid. A picture is a grid of squares, and each square is a number.
4. **Size** - more pixels and more shades make a sharper picture, and a bigger file.
5. **Squash** - throw away detail your eyes barely notice. This is how JPEG makes files small.
6. **Video** - a video is a flipbook of pictures. "Show only changes" shows how video skips what repeats.
7. **Your photo** - tap any pixel to read its numbers. You can load your own photo (it never leaves your device).

Every step has a **Hint** button. The heart step has **Undo**.

## Run it on your computer

You need Python 3 (any recent version). There is nothing to install and nothing to build.

```bash
cd pictures-are-just-numbers
python3 -m http.server 8125
```

Now open http://localhost:8125 in your browser.
(Opening `index.html` by double-click will not work, because browsers block JavaScript modules on `file://`.)

## Run the tests (optional)

```bash
node test/lib.test.mjs                 # checks the maths (needs Node 18+)
npm install playwright                 # one time, only for the next test
node test/play.mjs http://localhost:8125 shots   # plays the whole thing at 4 screen sizes
```

The second test needs the server above to be running. It saves screenshots in a `shots` folder.

## Put it online (free)

It is plain HTML/CSS/JS, so any static host works. On Vercel or Netlify: import this repo, leave the build command empty, and leave the output folder as the repo root.

## What is in each file

| File | What it is |
| --- | --- |
| `index.html` | The page skeleton (top bar, caption, stage, buttons). |
| `style.css` | All the look and layout. |
| `src/main.js` | The seven steps, the buttons, hints and undo. Start reading here. |
| `src/lib.js` | The maths: bits, colours, the sunset picture, the mini JPEG, the bouncing ball. No page code, so it is easy to test. |
| `src/sound.js` | A few quiet sounds made in code (no audio files). |
| `test/lib.test.mjs` | Unit tests for `lib.js`. |
| `test/play.mjs` | Opens the page in a real browser and plays through every step. |
| `vendor/fonts/` | The font (Bricolage Grotesque, SIL Open Font License). |

## Honest limits

- The squash step is a simplified JPEG. "% smaller" means "% of the numbers that became zero", not an exact file size.
- The sunset and the ball are drawn by a formula, not photographed. Real photos are noisier and shrink less.
- It was tested in a headless browser with simulated touches. It has not been tried on every real phone, and the sounds were never listened to by a person.

## Credits

Font: Bricolage Grotesque (SIL OFL, see `vendor/fonts/OFL.txt`). The "explorable" idea comes from Nicky Case's *Explorable Explanations*. No code was copied.
