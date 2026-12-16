# How GPS Finds You

A small, hands-on web page that shows how a phone finds where it is from satellites. Clean, light, map-like. Works on phones. About 6 minutes.

## What you do in it (6 steps)

1. **Ping** - a lighthouse pings your hidden phone. Drag a pin around the ring and see that distance alone gives a circle, not a point.
2. **Three circles** - move three towers so their circles cross cleanly. Bunched-up towers give a fuzzy answer.
3. **Clock** - your phone's clock is wrong, which shifts every circle. Turn the knob until the circles meet again.
4. **Orbit** - place satellites around the Earth so the position error gets small.
5. **Einstein** - guess how far off GPS would drift in a day without a relativity correction, then see it.
6. **The loop** - the whole idea in one picture, and a Play again button.

Every step has a **Hint** button. Sound is soft and has a mute button.

## Run it on your computer

You need Python 3. Nothing to install, nothing to build.

```bash
cd gps
python3 -m http.server 8141
```

Open http://localhost:8141. (Double-clicking `index.html` will not work: browsers block JavaScript modules on `file://`.)

## Run the tests (optional)

```bash
node test/lib.test.mjs                            # the maths (Node 18+)
npm install playwright                            # one time
node test/play.mjs http://localhost:8141 shots    # plays all 6 steps at 4 screen sizes
```

## How honest is it?

- The maps are flat and tiny, and distances are drawn at a friendly scale. Real GPS works in 3D with at least four satellites.
- The relativity numbers (about +38 microseconds a day, roughly 11 km of drift) are the real published figures.
- Real receivers also correct for the atmosphere, buildings and more. That is left out.
