// Run: serve sky/ (python3 -m http.server 8143) then  node test/play.mjs http://localhost:8143 shots
// Plays all eight steps with real clicks at four screen sizes, checks the sky colours are right, the sound really plays,
// text never overflows, and nothing in the layout moves within a step.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8143', out = process.argv[3] || './shots'; fs.mkdirSync(out, { recursive: true });
const ALL = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const sizes = process.env.ONLY ? ALL.filter(s => process.env.ONLY.split(',').includes(s[0])) : ALL;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let failures = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), wait = ms => p.waitForTimeout(ms);
  const set = (id, v) => p.evaluate(([id, v]) => { const r = document.getElementById(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  const idx = () => p.evaluate(() => window.__sky.S.i), done = () => p.evaluate(() => !!window.__sky.S.done[window.__sky.S.i]);
  const SEL = ['#cap', '#panel', '#ctl', '#status', '#next', '#back', '#inset'];
  const sig = () => p.evaluate(sel => sel.map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; }), SEL);
  let L0 = null; const same = async what => { const L1 = await sig(); L1.forEach((b, i) => b.forEach((v, k) => { if (k) assert.ok(Math.abs(v - L0[i][k]) <= 1, `${what}: ${b[0]} moved (${L0[i].join(',')} -> ${b.join(',')})`); })); };
  const clean = async what => { const r = await p.evaluate(() => {
      const bad = [], y = s => document.querySelector(s).getBoundingClientRect(), cap = y('#cap'), pan = y('#panel'), ins = y('#inset'), insOn = !document.getElementById('inset').classList.contains('off'), desk = innerWidth >= 900;
      if (!desk && cap.bottom > pan.top - 4) bad.push('caption runs into the panel');
      if (insOn && !desk && ins.top < cap.bottom + 2) bad.push('inset overlaps caption');
      if (insOn && ins.bottom > pan.top - 2 && !desk) bad.push('inset overlaps panel');
      for (const id of ['text', 'status', 'ctl']) { const e = document.getElementById(id); if (e.scrollHeight > e.clientHeight + 1) bad.push(id + ' text is cut off (' + e.scrollHeight + ' > ' + e.clientHeight + ')'); }
      if (document.documentElement.scrollHeight > innerHeight + 1) bad.push('page scrolls');
      document.querySelectorAll('#panel button, #panel .chip, #panel input').forEach(e => { const b = e.getBoundingClientRect(); if (b.right > pan.right + 1 || b.left < pan.left - 1) bad.push('outside the panel: ' + (e.textContent || e.id).slice(0, 20)); });
      const c = document.getElementById('ctl').getBoundingClientRect(); document.querySelectorAll('#ctl button, #ctl .chip, #ctl input').forEach(e => { const b = e.getBoundingClientRect(); if (b.bottom > c.bottom + 1 || b.top < c.top - 1) bad.push('controls spill out: ' + (e.textContent || e.id).slice(0, 20)); });
      return bad; }); assert.deepEqual(r, [], what + ': ' + r.join('; ')); };
  const pixel = (fx, fy) => p.evaluate(([fx, fy]) => { const c = document.getElementById('sky'), d = c.getContext('2d').getImageData(Math.round(fx * c.width), Math.round(fy * c.height), 1, 1).data; return [d[0], d[1], d[2]]; }, [fx, fy]);
  const next = async () => { const i = await idx(); await clean('step ' + (i + 1)); await same('step ' + (i + 1)); await shot('x' + i); await p.click('#next', { force: true }); await wait(300); L0 = await sig(); };
  const pickAns = async k => { await p.click(`[data-act="pick"][data-k="${k}"]`, { force: true }); await wait(200); };
  try {
    await p.goto(base + '/index.html'); await wait(500); await shot('0-start'); await p.click('#startBtn'); await wait(2800);
    assert.equal(await p.evaluate(() => window.__sky.sound.state), 'running', 'audio running');
    const lv = await p.evaluate(() => window.__sky.sound.level()); assert.ok(lv > 0.0008, 'the calm drone is audible, level ' + lv);
    L0 = await sig();
    // 1 light
    assert.equal(await idx(), 0); assert.equal(await done(), false); await set('lam', 420); await wait(100); assert.equal(await done(), false, 'one end is not enough'); await set('lam', 685); await wait(200); assert.ok(await done(), 'step 1 done'); await set('lam', 450); await wait(200); await next();
    // 2 bounce
    assert.equal(await idx(), 1); const grp = async (lam) => { await set('lam', lam); await p.click('[data-act="fire"]', { force: true }); await wait(2600); };
    await grp(450); await grp(550); assert.equal(await done(), false); await grp(650); await wait(500); assert.ok(await done(), 'step 2 done');
    const t = await p.evaluate(() => window.__sky.st.tally); assert.ok(t[0].s > t[2].s, `blue bounced more than red: ${t[0].s} vs ${t[2].s}`); assert.ok(t[0].f === 30 && t[2].f === 30, 'exactly 30 fired');
    await shot('2-bounce'); await next();
    // 3 air
    assert.equal(await idx(), 2); await wait(300); const noon = await pixel(0.08, 0.3); assert.ok(noon[2] > noon[0] + 25 && noon[2] > 120, 'noon sky is blue ' + noon);
    await p.click('#airBtn', { force: true }); await wait(300); const black = await pixel(0.08, 0.3); assert.ok(black[0] < 30 && black[1] < 30 && black[2] < 45, 'no air = black sky ' + black); assert.equal(await done(), false);
    await p.click('#airBtn', { force: true }); await wait(300); assert.ok(await done(), 'step 3 done'); await next();
    // 4 sunset
    assert.equal(await idx(), 3); assert.equal(await p.evaluate(() => !!document.getElementById('sun')), false, 'no slider before the guess'); await pickAns(2); await wait(200);
    L0 = await sig(); const before = await pixel(0.08, 0.3); await set('sun', 3); await wait(300); const sp = await p.evaluate(() => window.__sky.pos()), sunset = await pixel((sp.x + 70) / w, (sp.y - 25) / h); await shot('4-low'); assert.ok(await done(), 'step 4 done');
    const lowY = await p.evaluate(() => { const g = window.__sky; return g.V.sunEl; }); assert.ok(lowY <= 6);
    assert.ok(sunset[0] > sunset[2] + 20 || sunset[0] > 180, 'sky near the low sun is warm ' + sunset + ' vs noon ' + before); await set('sun', 60); await wait(200); await next();
    // 5 violet
    assert.equal(await idx(), 4); await wait(300); const lilac = await pixel(0.08, 0.3); assert.ok(lilac[0] > lilac[1] + 10, 'starts lilac ' + lilac);
    for (const a of ['sun', 'soak', 'eye']) { assert.equal(await done(), false); await p.click(`[data-act="${a}"]`, { force: true }); await wait(150); } await wait(200); const blue = await pixel(0.08, 0.3); assert.ok(blue[2] > blue[0] + 40, 'ends blue ' + blue); assert.ok(await done(), 'step 5 done'); await next();
    // 6 clouds
    assert.equal(await idx(), 5); await wait(200); const b6 = await pixel(0.08, 0.3); await set('size', 4); await wait(300); const w6 = await pixel(0.08, 0.3); assert.ok(Math.max(...w6) - Math.min(...w6) < Math.max(...b6) - Math.min(...b6) - 30, `huge particles wash out the colour ${b6} -> ${w6}`); assert.ok(await done(), 'step 6 done'); await next();
    // 7 mars
    assert.equal(await idx(), 6); await pickAns(1); await wait(300); L0 = await sig(); assert.equal(await done(), false); const mday = await pixel(0.08, 0.3); assert.ok(mday[0] > mday[2] + 40, 'Mars noon is butterscotch ' + mday);
    await set('sun', 3); await wait(300); assert.ok(await done(), 'step 7 done'); await shot('7-mars'); await next();
    // 8 challenge
    assert.equal(await idx(), 7); assert.equal(await done(), false); await set('size', 4); await set('tau', 0.12); await wait(200); assert.equal(await done(), false, 'scattering alone is not enough');
    await p.click('[data-act="g1"]', { force: true }); await wait(200); await set('size', 0); await wait(300); assert.ok(await done(), 'green sun with a red-eating gas'); await shot('8-green'); await clean('step 8'); await same('step 8');
    await p.click('#next', { force: true }); await wait(500); assert.ok(await p.evaluate(() => !document.getElementById('end').hidden), 'ending shows'); await shot('9-end');
    assert.deepEqual(errors, [], 'no page errors'); console.log(`${name} (${w}x${h}): all steps pass`);
  } catch (e) { failures++; console.log(`${name} (${w}x${h}) FAILED: ${e.message}`); await shot('fail').catch(() => {}); if (errors.length) console.log(errors); }
  await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
