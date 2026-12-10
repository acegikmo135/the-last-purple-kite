// Renders every sound offline and checks the numbers: audible but quiet, never clipping, and SHORT.
// (This proves nothing is broken. It cannot tell you whether it sounds nice: listen to it.)
// Run with the bent/ folder served:  node test/sound.test.mjs http://localhost:8124
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8124';
const b = await chromium.launch(), p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => { const O = window.OfflineAudioContext; window.AudioContext = class extends O { constructor() { super(2, 44100 * 3, 44100); window.__ctx = this; } resume() { return Promise.resolve(); } }; });
await p.goto(base + '/index.html');
const res = await p.evaluate(async () => {
  async function render(fn) { const m = await import('./src/sound.js?x=' + Math.random()); m.sound.start(); fn(m.sound); return window.__ctx.startRendering(); }
  const stats = buf => { const d = buf.getChannelData(0), sr = buf.sampleRate; let peak = 0, sq = 0; for (const v of d) { peak = Math.max(peak, Math.abs(v)); sq += v * v; } let last = 0; for (let i = d.length - 1; i >= 0; i--) if (Math.abs(d[i]) > 0.002) { last = i; break; }
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4), endsAt: +(last / sr).toFixed(2) }; };
  const o = {};
  for (const n of ['tap', 'add', 'off', 'step', 'slide', 'whoosh', 'win']) o[n] = stats(await render(s => s[n](0)));
  for (const n of ['drag', 'learn']) o[n] = stats(await render(s => s[n](0.5)));
  o.addTenTimes = stats(await render(s => { for (let i = 0; i < 10; i++) s.add(i); }));
  return o;
});
for (const [k, v] of Object.entries(res)) console.log(k.padEnd(12), JSON.stringify(v));
for (const k of ['tap', 'add', 'off', 'step', 'whoosh', 'win']) { const v = res[k]; assert.ok(v.rms > 0.0003, k + ' is silent'); assert.ok(v.peak < 0.4, k + ' is too loud (' + v.peak + ')'); assert.ok(v.endsAt < 0.5, k + ' rings too long (' + v.endsAt + ' s)'); }
for (const k of ['drag', 'learn']) assert.ok(res[k].peak === 0, k + ' should be silent');
assert.ok(res.slide.peak < 0.1 && res.slide.endsAt < 0.1, 'slide tick should be tiny');
assert.equal(errs.length, 0, errs.join('\n')); console.log('sound: ok'); await b.close();
