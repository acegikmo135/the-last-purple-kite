# How Shazam Hears a Song

A hands-on web page that shows how a phone can name a song from five seconds of sound, even in a noisy cafe.
Dark purple with neon. One long page: each section unlocks the next. Works on phones. About 7 minutes.

## What you do in it (7 sections)

1. **Wiggle** - play a tone, change pitch and volume, see the sound wave.
2. **Hidden notes** - a mix of two notes is shown as bars. Tap the two tallest (this is a Fourier transform).
3. **Picture** - press piano keys and watch sound become a picture (a spectrogram).
4. **Stars** - guess how much of the picture is kept, then keep only the loudest dots and listen to only those.
5. **Pairs** - tap a star and see which stars it joins. Each pair becomes a number.
6. **Match** - pick a mystery clip, add noise or cafe chatter, and watch the votes pile up on one spot. Then fool it with a decoy.
7. **Humming** - a hum has the right notes but still gets no match. Try both.

Every section has a **Hint** button. The tunes are made up in code, so nothing is copyrighted and no audio files are used.
The microphone is never used.

## Run it on your computer

You need Python 3. Nothing to install, nothing to build.

```bash
cd shazam
python3 -m http.server 8144
```

Open http://localhost:8144. (Double-clicking `index.html` will not work: browsers block JavaScript modules on `file://`.)

## Run the tests (optional)

```bash
node test/lib.test.mjs                            # the fingerprinting itself (Node 18+)
npm install playwright                            # one time
node test/play.mjs http://localhost:8144 shots    # plays all 7 sections at 4 screen sizes
```

## How honest is it?

- The method (spectrogram, loudest peaks, pairs of peaks, voting on a time offset) is the real idea behind Shazam-style search, in a small form.
- The real service has millions of songs and far more engineering. Here the library is 6 short made-up tunes, so it is easier than real life.
- The "noise" is made-up white noise and synthetic chatter, not a recording of a real cafe.
