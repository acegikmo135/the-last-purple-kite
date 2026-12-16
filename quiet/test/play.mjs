// Run: serve quiet/ (python3 -m http.server 8142) then  node test/play.mjs http://localhost:8142 shots
// Plays all six tabs with real clicks at four screen sizes, checks the sound really plays, and checks the layout never jumps.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8142', out = process.argv[3] || './shots'; fs.mkdirSync(out, { recursive: true });
const ALL = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const sizes = process.env.ONLY ? ALL.filter(s => process.env.ONLY.split(',').includes(s[0])) : ALL;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let failures = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), wait = ms => p.waitForTimeout(ms);
  const set = (id, v) => p.evaluate(([id, v]) => { const r = document.getElementById(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  const idx = () => p.evaluate(() => window.__q.S.i), done = () => p.evaluate(() => window.__q.S.done[window.__q.S.i]);
  const sig = () => p.evaluate(() => ['#head', '#sub', '#view', '#ctl', '#say', '#next', '#tabs'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; }));
  let L0 = null; const same = async what => { const L1 = await sig(); L1.forEach((b, i) => b.forEach((v, k) => { if (k) assert.ok(Math.abs(v - L0[i][k]) <= (b[0] === '#next' ? 4 : 1), `${what}: ${b[0]} moved (${L0[i].slice(1)} -> ${b.slice(1)})`); })); };
  const fits = async what => { const bad = await p.evaluate(() => { const r = [], vw = innerWidth, vh = innerHeight; document.querySelectorAll('#app *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && getComputedStyle(e).visibility !== 'hidden' && !e.closest('#ask[hidden]') && !e.closest('svg') && (b.right > vw + 1 || b.bottom > vh + 1 || b.left < -1)) r.push((e.id || e.className || e.tagName) + ' ' + Math.round(b.right) + 'x' + Math.round(b.bottom)); }); return r; }); assert.equal(bad.length, 0, what + ' sticks out: ' + bad.join(', ')); };
  const clean = async what => { const r = await p.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect(), bad = []; const seq = ['#head', '#sub', '#view', '#ctl', '#say', 'footer']; for (let i = 0; i < seq.length - 1; i++) if (y(seq[i]).bottom > y(seq[i + 1]).top + 1) bad.push(seq[i] + ' overlaps ' + seq[i + 1] + ' by ' + Math.round(y(seq[i]).bottom - y(seq[i + 1]).top)); const m = document.querySelector('main'); if (m.scrollHeight > m.clientHeight + 1) bad.push('main scrolls ' + (m.scrollHeight - m.clientHeight)); return bad; }); assert.equal(r.length, 0, what + ': ' + r.join(', ')); };
  const level = () => p.evaluate(() => window.__q.audio.level());
  const next = async () => { await clean('step ' + (await idx() + 1)); await same('step ' + (await idx() + 1)); await shot('x' + await idx()); await p.click('#next', { force: true }); await wait(400); L0 = await sig(); };
  const hearIt = async what => { await p.click('#play'); await wait(500); const l = await level(); assert.ok(l > 0.004, what + ': nothing audible, level ' + l); };
  try {
    await p.goto(base + '/index.html'); await wait(500); await shot('0-start'); await p.click('#startBtn'); await wait(800); assert.equal(await p.evaluate(() => window.__q.audio.ctx.state), 'running', 'audio running');
    L0 = await sig();
    // 1 see
    assert.equal(await idx(), 0); await fits('see'); assert.ok(await p.evaluate(() => window.__q.audio.level()) < 0.003, 'quiet before Hear it');
    await hearIt('step 1'); await set('pitch', 70); await wait(100); await set('vol', 90); await wait(300); await shot('1-see'); assert.ok(await done(), 'step 1 done'); await next();
    // 2 add
    assert.equal(await idx(), 1); await fits('add'); await hearIt('step 2 in step'); await set('ph', 0); await wait(300); const loud = await level(); await set('ph', 180); await wait(500); const quiet = await level();
    assert.ok(quiet < loud * 0.15, `opposite waves cancel in the real sound: loud ${loud.toFixed(3)} vs quiet ${quiet.toFixed(4)}`); await shot('2-add'); assert.ok(await done()); await next();
    // 3 beats
    assert.equal(await idx(), 2); await fits('beats'); await hearIt('step 3'); await set('fb', 4300); await wait(200); await shot('3-wobble'); assert.ok(!(await done()));
    const fm = await p.evaluate(() => window.__q.st.fm); await set('fb', Math.round(fm * 10)); await p.waitForFunction(() => window.__q.S.done[2], null, { timeout: 4000 }); await shot('3-tuned'); await next();
    // 4 flip (prediction first)
    assert.equal(await idx(), 3); await fits('flip'); await shot('4-ask'); assert.ok(await p.isVisible('#ask'), 'prediction question shows'); await p.click('#ask [data-g=high]'); await wait(200);
    await hearIt('step 4'); await p.click('#flip'); await set('dl', 30); await set('pt', 0); await wait(500); const lowL = await level(); await shot('4-low'); await set('pt', 100); await wait(500); const highL = await level(); await shot('4-high');
    assert.ok(lowL < highL, `the late copy is louder for high sounds: low ${lowL.toFixed(3)} high ${highL.toFixed(3)}`); assert.ok(await done(), 'step 4 done'); await next();
    // 5 noise
    assert.equal(await idx(), 4); await fits('noise'); await p.click('#play'); for (const k of ['engine', 'chatter', 'fan']) await p.click(`[data-k=${k}]`); await wait(600); const raw = await level(); await shot('5-raw');
    await p.click('#anc'); await p.click('#cush'); await wait(900); const calm = await level(); await shot('5-calm'); assert.ok(raw > 0.004 && calm < raw, `noise is quieter with both on: ${raw.toFixed(3)} -> ${calm.toFixed(3)}`); assert.ok(await done(), 'step 5 done'); await next();
    // 6 puzzle
    assert.equal(await idx(), 5); await fits('puzzle'); await set('a1', 80); await set('p1', 220); await wait(100); assert.ok(!(await done())); await shot('6-half'); await set('a2', 50); await set('p2', 70); await wait(300); await shot('6-silence'); assert.ok(await done(), 'puzzle solved');
    await fits('puzzle solved'); await clean('puzzle solved'); await p.click('#hintBtn'); assert.ok((await p.textContent('#tipline')).length > 5, 'hint shows words');
    await p.click('#next', { force: true }); await wait(400); assert.equal(await idx(), 0, 'play again goes back to the first tab');
    // tabs: locked ones are disabled at first
  } catch (e) { errors.push('FAIL: ' + e.message); await shot('fail').catch(() => {}); }
  console.log(name.padEnd(8), `${w}x${h}`, ' errors:', errors.length ? errors.join(' | ') : 0); if (errors.length) failures++;
  await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
