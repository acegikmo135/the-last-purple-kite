// Run: serve shazam/ (python3 -m http.server 8144) then  node test/play.mjs http://localhost:8144 shots
// Plays all seven sections with real clicks at four screen sizes: checks the sound really plays, the pictures really draw,
// the matching really works through noise, text never overflows, and nothing in a section moves around.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8144', out = process.argv[3] || './shots'; fs.mkdirSync(out, { recursive: true });
const ALL = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const sizes = process.env.ONLY ? ALL.filter(s => process.env.ONLY.split(',').includes(s[0])) : ALL;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let failures = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), wait = ms => p.waitForTimeout(ms);
  const set = (id, v) => p.evaluate(([id, v]) => { const r = document.getElementById(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  const level = () => p.evaluate(() => window.__sh.sound.level()), isDone = i => p.evaluate(i => !!window.__sh.done[i], i);
  const box = sel => p.locator(sel).boundingBox();
  const sig = i => p.evaluate(i => { const sec = document.getElementById('s' + (i + 1)), t = sec.getBoundingClientRect().top; return [...sec.querySelectorAll('canvas, .ctl, .status, .foot, h2, .lead')].map(e => { const b = e.getBoundingClientRect(); return [e.className || e.tagName, Math.round(b.x), Math.round(b.y - t), Math.round(b.width), Math.round(b.height)]; }); }, i);
  const clean = async (i, what) => { const bad = await p.evaluate(i => { const sec = document.getElementById('s' + (i + 1)), r = []; sec.querySelectorAll('.status').forEach(e => { if (e.scrollHeight > e.clientHeight + 1) r.push('status cut off: ' + e.textContent.slice(0, 50)); }); if (document.documentElement.scrollWidth > innerWidth + 1) r.push('page scrolls sideways'); sec.querySelectorAll('button, .chip, input, canvas').forEach(e => { const b = e.getBoundingClientRect(); if (b.right > innerWidth + 1 || b.left < -1) r.push('off screen: ' + (e.textContent || e.id || e.className).slice(0, 20)); }); return r; }, i); assert.deepEqual(bad, [], what + ': ' + bad.join('; ')); };
  const stay = async (i, S0, what) => { const S1 = await sig(i); assert.equal(S1.length, S0.length); S1.forEach((b, k) => b.forEach((v, j) => { if (j) assert.ok(Math.abs(v - S0[k][j]) <= 1, `${what}: ${b[0]} moved (${S0[k].join(',')} -> ${b.join(',')})`); })); };
  const go = async i => { await p.evaluate(i => document.getElementById('s' + (i + 1)).scrollIntoView({ block: 'start', behavior: 'instant' }), i); await wait(250); };
  const nextBtn = async i => { await clean(i, 'section ' + (i + 1)); await shot('s' + (i + 1)); await p.click(`#s${i + 1} [data-next]`, { force: true }); await wait(900); };
  try {
    await p.goto(base + '/index.html'); await wait(400); await shot('0-hero'); await p.click('#begin'); await wait(1500);
    assert.equal(await p.evaluate(() => window.__sh.sound.state), 'running', 'audio running');
    // 1 wiggle
    await go(0); let S0 = await sig(0); assert.equal(await isDone(0), false); await set('pitch', 120); await set('pitch', 120); await set('vol', 70); await p.click('#play1'); await wait(400); assert.ok(await level() > 0.02, 'tone is audible ' + await level()); assert.equal(await isDone(0), false, 'needs high too');
    await set('pitch', 800); await wait(300); assert.ok(await isDone(0), 'section 1 done'); await stay(0, S0, 'section 1'); await p.click('#play1'); await wait(500); assert.ok(await level() < 0.01, 'stops when told'); await nextBtn(0);
    // 2 hidden tones
    await go(1); S0 = await sig(1); const cb = await box('#c2'), tones = await p.evaluate(() => window.__sh.secs[1].st.tones); const X = f => cb.x + f / 2000 * cb.width, Y = cb.y + cb.height * 0.5;
    await p.mouse.click(X(tones[0] + 400 > 1900 ? tones[0] - 400 : tones[0] + 400), Y); await wait(150); assert.equal(await isDone(1), false); assert.match(await p.textContent('#st1'), /Nothing tall/);
    await p.mouse.click(X(tones[0]), Y); await wait(150); assert.equal(await isDone(1), false); await p.mouse.click(X(tones[1]), Y); await wait(250); assert.ok(await isDone(1), 'section 2 done'); await p.click('#play2'); await wait(400); assert.ok(await level() > 0.01, 'mix audible'); await p.click('#play2'); await stay(1, S0, 'section 2'); await nextBtn(1);
    // 3 spectrogram
    await go(2); S0 = await sig(2); const kb = async k => { const b = await box(`#keys button:nth-child(${k + 1})`); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const ink = () => p.evaluate(() => { const c = document.getElementById('c3'), d = c.getContext('2d').getImageData(c.width - 40, 0, 40, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) n++; return n; });
    assert.equal(await ink(), 0, 'blank before any key');
    for (const k of [0, 3, 6]) { const [x, y] = await kb(k); await p.mouse.move(x, y); await p.mouse.down(); await wait(450); if (k === 0) { assert.ok(await level() > 0.01, 'key makes sound'); assert.ok(await ink() > 3, 'the note draws a line'); } await p.mouse.up(); await wait(150); }
    assert.ok(await isDone(2), 'section 3 done'); await stay(2, S0, 'section 3'); await nextBtn(2);
    // 4 keep the stars
    await go(3); S0 = await sig(3); assert.equal(await p.evaluate(() => document.getElementById('per').disabled), true, 'slider waits for a guess'); await p.click('#q4 [data-k="2"]'); await wait(200); assert.equal(await isDone(3), false);
    const before = await p.evaluate(() => window.__sh.secs[3].st.stars.length); await set('per', 5); await wait(200); const after = await p.evaluate(() => window.__sh.secs[3].st.stars.length); assert.ok(after < before / 2, `fewer stars: ${before} -> ${after}`); assert.ok(await isDone(3), 'section 4 done');
    await p.click('#hear4'); await wait(500); assert.ok(await level() > 0.003, 'star playback audible ' + await level()); await shot('4-stars'); await stay(3, S0, 'section 4'); await nextBtn(3);
    // 5 pairs
    await go(4); S0 = await sig(4); const c5 = await box('#c5'), st5 = await p.evaluate(() => { const s = window.__sh.secs[4].st; return s.stars.filter(a => s.pairs.some(q => q.a === a)).map(a => ({ t: a.t, k: a.k })); });
    const pick = []; for (const a of st5) { if (pick.every(b => Math.abs(b.t - a.t) > 10)) pick.push(a); if (pick.length === 3) break; } assert.equal(pick.length, 3, 'found 3 stars with partners');
    for (const a of pick) { await p.mouse.click(c5.x + (a.t + 0.5) / 185 * c5.width, c5.y + c5.height - (a.k + 0.5) / 128 * c5.height); await wait(150); }
    assert.ok(await isDone(4), 'section 5 done'); await shot('5-pairs'); await stay(4, S0, 'section 5'); await nextBtn(4);
    // 6 the match
    await go(5); S0 = await sig(5); await set('noise', 50); await p.click('#pick6 [data-k="3"]'); await p.click('#id6'); await wait(300); let r = await p.evaluate(() => window.__sh.secs[5].st.res); assert.equal(r.id, 3, 'found Lantern through 50% noise'); assert.ok(r.votes > 40, 'many votes: ' + r.votes); assert.equal(await isDone(5), false, 'needs fooling too');
    await shot('6-match'); await p.click('#listen6'); await wait(400); assert.ok(await level() > 0.003, 'noisy clip audible');
    await p.click('#pick6 [data-k="6"]'); await set('noise', 20); await p.click('#id6'); await wait(300); r = await p.evaluate(() => window.__sh.secs[5].st.res); assert.equal(r.id, -1, 'the decoy is not matched'); assert.ok(await isDone(5), 'section 6 done'); await stay(5, S0, 'section 6'); await nextBtn(5);
    // 7 humming
    await go(6); S0 = await sig(6); await p.click('#hum'); await wait(300); assert.equal(await isDone(6), false); const hum = await p.evaluate(() => window.__sh.secs[6].st.hum); assert.equal(hum.id, -1, 'hum is not matched'); await p.click('#real'); await wait(300); assert.ok(await isDone(6), 'section 7 done'); await stay(6, S0, 'section 7');
    await clean(6, 'section 7'); await shot('s7'); await p.click('#s7 [data-next]', { force: true }); await wait(900); assert.equal(await p.evaluate(() => document.getElementById('end').classList.contains('locked')), false, 'ending unlocked'); await shot('9-end');
    assert.deepEqual(errors, [], 'no page errors'); console.log(`${name} (${w}x${h}): all sections pass`);
  } catch (e) { failures++; console.log(`${name} (${w}x${h}) FAILED: ${e.message.split('\n').slice(0, 6).join('\n')}`); await shot('fail').catch(() => {}); if (errors.length) console.log(errors); }
  await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
