# Making Silence (how noise-cancelling headphones work)

A small, hands-on web page about how headphones erase sound by adding sound. Bright and playful. Works on phones. About 6 minutes.
**Use headphones if you can.** It works on speakers too, and there is a mute button.

## What you do in it (6 tabs)

1. **See** - a sound is a wave. Change its pitch and size and hear it.
2. **Add** - two waves add up. Make them line up (louder) or opposite (silent).
3. **Beats** - tune your string against a hidden one. Close pitches make a wobble that slows to nothing.
4. **Flip** - guess first, then flip a wave upside down and add it to the original. Then see what a small delay does, especially to high pitches.
5. **Noise** - turn noise cancelling on for an engine, a fan and chatter. It is good at steady low sounds and weak at chatter.
6. **Silence** - a puzzle: set two noise waves to cancel them out completely.

Every tab has a **Hint** button.

## Run it on your computer

You need Python 3. Nothing to install, nothing to build.

```bash
cd quiet
python3 -m http.server 8142
```

Open http://localhost:8142. (Double-clicking `index.html` will not work: browsers block JavaScript modules on `file://`.)

## Run the tests (optional)

```bash
node test/lib.test.mjs                            # the maths (Node 18+)
npm install playwright                            # one time
node test/play.mjs http://localhost:8142 shots    # plays all 6 tabs at 4 screen sizes, checks real sound levels
```

## How honest is it?

- Real headphones do this with microphones and fast chips. Here the "anti-noise" is made in code, and the engine, fan and chatter are synthesised.
- The cut-off between sounds that can be cancelled and sounds that cannot (about 700 to 1500 Hz) is a simplified model, not a measurement of any product.
- A few of the numbers (like "under 12 percent left") are outputs of this model, not lab results.
