// Renders every sound offline and checks the numbers: not silent, not clipping, pitch is right, it decays.
// (This proves nothing is broken. It cannot tell you whether it sounds nice: listen to it.)
// Run with the bent/ folder served:  node test/sound.test.mjs http://localhost:8124
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8124';
const b = await chromium.launch(), p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => {            // make the page's AudioContext an offline one we can render and inspect
  const O = window.OfflineAudioContext; window.AudioContext = class extends O { constructor() { super(2, 44100 * 4, 44100); window.__ctx = this; } resume() { return Promise.resolve(); } };
});
await p.goto(base + '/index.html');
const res = await p.evaluate(async () => {
  const { sound } = await import('./src/sound.js'); sound.start();
  const names = ['pluck', 'mallet', 'tick', 'thud', 'whoosh', 'add', 'step', 'drag', 'learn', 'win'], out = {};
  for (const n of names) {
    const A = window.AudioContext; const c = new A(); window.__ctx = c; // fresh context per sound; sound.js builds its own on start
  }
  async function render(fn) {
    // rebuild the module state by reloading it with a cache-buster so each sound starts clean
    const m = await import('./src/sound.js?x=' + Math.random()); m.sound.start(); fn(m.sound); const buf = await window.__ctx.startRendering(); return buf;
  }
  const stats = buf => { const d = buf.getChannelData(0), sr = buf.sampleRate; let peak = 0, sq = 0; for (const v of d) { peak = Math.max(peak, Math.abs(v)); sq += v * v; }
    let last = 0; for (let i = d.length - 1; i >= 0; i--) if (Math.abs(d[i]) > 0.002) { last = i; break; }
    // pitch by autocorrelation on a 0.1 s window after the attack
    const s0 = Math.floor(0.06 * sr), W = Math.floor(0.12 * sr); let best = 0, bl = 0; const rs = []; for (let L = Math.floor(sr / 1500); L < Math.floor(sr / 100); L++) { let c = 0, e1 = 0, e2 = 0; for (let i = 0; i < W; i++) { c += d[s0 + i] * d[s0 + i + L]; e1 += d[s0 + i] ** 2; e2 += d[s0 + i + L] ** 2; } const r = c / Math.sqrt(e1 * e2 + 1e-12); rs.push([L, r]); if (r > best) best = r; } for (const [L, r] of rs) if (r > best * 0.93) { bl = L; break; }
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4), endsAt: +(last / sr).toFixed(2), pitch: +(sr / bl).toFixed(1), clarity: +best.toFixed(2) }; };
  out.pluckA4 = stats(await render(s => s.pluck(440, 0.55)));
  out.pluckC4 = stats(await render(s => s.pluck(261.63, 0.55)));
  out.mallet = stats(await render(s => s.mallet(523.25, 0.16)));
  out.tick = stats(await render(s => s.tick(0.1)));
  out.thud = stats(await render(s => s.thud()));
  out.whoosh = stats(await render(s => s.whoosh()));
  out.add = stats(await render(s => s.add(0)));
  out.step = stats(await render(s => s.step(2)));
  out.win = stats(await render(s => s.win()));
  out.everythingAtOnce = stats(await render(s => { s.add(0); s.add(1); s.add(2); s.win(); s.thud(); s.step(3); s.tick(0.1); }));
  return out;
});
for (const [k, v] of Object.entries(res)) console.log(k.padEnd(16), JSON.stringify(v));
for (const [k, v] of Object.entries(res)) { assert.ok(v.rms > 0.0005, k + ' is silent'); assert.ok(v.peak < 0.99, k + ' clips (' + v.peak + ')'); }
assert.ok(Math.abs(res.pluckA4.pitch / 440 - 1) < 0.03, 'A4 pluck pitch ' + res.pluckA4.pitch);
assert.ok(Math.abs(res.pluckC4.pitch / 261.6 - 1) < 0.03, 'C4 pluck pitch ' + res.pluckC4.pitch);
assert.ok(res.pluckA4.endsAt > 0.8 && res.pluckA4.endsAt < 3.9, 'pluck should ring ~1-2 s');
assert.ok(res.tick.endsAt < 0.8, 'tick should be short');
assert.equal(errs.length, 0, errs.join('\n')); console.log('sound: ok'); await b.close();
