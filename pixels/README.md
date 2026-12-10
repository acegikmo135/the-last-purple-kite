# Pictures are just numbers

A short, hands-on explorable about how a screen shows photos and videos. You start with one switch and end up reading the numbers of a real picture.

## Run it
No build step. Serve the folder (ES modules do not load from `file://`):

    python3 -m http.server 8125      # then open http://localhost:8125

Tests:

    node test/lib.test.mjs                          # maths: bits, colour, compression, video
    node test/play.mjs http://localhost:8125 shots  # Playwright playthrough at 4 screen sizes (needs `playwright`; ONLY=phone-s,desktop picks sizes)

## The seven steps
1. **A switch** - eight switches make a byte. Make 5, 37, then 255. A grey square shows the number as brightness.
2. **A colour** - three bytes (red, green, blue) make one pixel. Mix yellow, teal and orange; the bytes are shown as bits and the hex code at the end.
3. **A picture** - an 8 x 8 grid of 0s and 1s. Paint a heart; undo; show the digits. 64 bits = 8 bytes.
4. **Size** - more pixels and more shades per colour mean more bytes. Sizes are computed (`pixels x 3 x bits / 8`).
5. **Squash** - a small real JPEG: 8 x 8 blocks, a cosine transform, then rounding. The slider sets how much is thrown away; "Show what was lost" shows the difference. The "numbers kept" count is the real count of non-zero values after rounding.
6. **Video** - a bouncing ball in 16 frames. Speed and scrub; the data rate is computed for this little clip and for HD. "Show only changes" greys out every pixel that is the same as in the last frame: that is the idea behind video compression.
7. **Your photo** - tap pixels to read their red, green and blue as numbers, bits and hex. "My photo" loads a picture from the device; it is drawn on a canvas in the page and never uploaded.

## Hint button and Undo
Every step has a Hint button. Its text depends on what you have done so far, with "show me" (highlight the control) and a button that does just the next small step. The grid has Undo. The Hint button pulses after 18 seconds without input.

## Files
- `src/lib.js` - all the maths and the two generated pictures (a sunset drawn by a formula, so it can be sampled at any size, and a bouncing-ball clip). No DOM, unit tested.
- `src/main.js` - the seven scenes and input.
- `src/sound.js` - a few calm, very short interface sounds (WebAudio, no files). Silent while dragging.

## Honest limits
- It is a simplified picture of real formats. The JPEG step skips colour handling and entropy coding, so "% smaller" is "% of the numbers that became zero", not an exact file size.
- The sunset and the ball are made by a formula, not photographed. Real photos are noisier and compress less.
- Sounds were only checked to exist and not throw; nobody has listened to them. Touch feel was tested only with synthetic pointer events in headless Chromium.

## Credits
Font: Bricolage Grotesque (SIL OFL, see `vendor/fonts/OFL.txt`). Design principles from Nicky Case's "Explorable Explanations". No code copied.
