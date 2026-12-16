# Why Is the Sky Blue?

A small, hands-on web page about why the sky is blue by day and red at sunset, and why a sunset on Mars is blue.
Dark, cinematic look. Works on phones. About 7 minutes.

## What you do in it (8 steps)

1. **Light** - slide through the colours of a prism. Each colour is a wave of a different length.
2. **Bounce** - fire photons through a box of air. Blue bounces much more than red.
3. **The sky** - remove the air and the noon sky goes black.
4. **Sunset** - guess the colour first, then drag the sun down and watch how much more air its light crosses.
5. **Violet** - why isn't the sky violet? Switch on three reasons one by one.
6. **Clouds** - make the particles big and the blue fades to white.
7. **Mars** - guess first, then see Mars: a butterscotch day and a blue sunset glow.
8. **Challenge** - build a green sunset on an alien planet.

Every step has a **Hint** button. Sound is a quiet drone that follows the sun, plus soft pings. There is a mute button.

## Run it on your computer

You need Python 3. Nothing to install, nothing to build.

```bash
cd sky
python3 -m http.server 8143
```

Open http://localhost:8143. (Double-clicking `index.html` will not work: browsers block JavaScript modules on `file://`.)

## Run the tests (optional)

```bash
node test/lib.test.mjs                            # checks the physics (Node 18+)
npm install playwright                            # one time
node test/play.mjs http://localhost:8143 shots    # plays all 8 steps at 4 screen sizes
```

## How honest is the science?

- The sky colours come from a small model: 16 wavelengths, the 1/wavelength^4 scattering law, and a simple eye-colour fit. It is tuned to look right, not a research simulation.
- The three "why not violet" reasons are real, but their sizes are rough. The eye's low violet sensitivity is the biggest one.
- The Mars sky is a simplified, tuned model of fine dust that scatters blue forward.
- A green sunset is not found in nature. The challenge needs a made-up gas that absorbs red.

Everything you see and hear is made in code. No images, no audio files.
