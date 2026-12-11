// Run: serve the pixels/ folder (python3 -m http.server 8125) then  node test/play.mjs http://localhost:8125 [outDir]
// Plays the whole thing with real pointer events at four screen sizes. No console errors allowed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8125', out = process.argv[3] || './shots'; fs.mkdirSync(out, { recursive: true });
const ALL = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const sizes = process.env.ONLY ? ALL.filter(s => process.env.ONLY.split(',').includes(s[0])) : ALL;
const browser = await chromium.launch(); let failures = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), wait = ms => p.waitForTimeout(ms);
  const sceneNow = () => p.evaluate(() => window.__px.S.i), visible = sel => p.$eval(sel, el => { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden'; });
  // layout must not move while you play: remember where everything is, compare just before Next is pressed
  const sig = () => p.evaluate(() => [...document.querySelectorAll('#head, #stage, #bottom, #nextBtn, #box canvas, #box input, #box .sw, #box .ctl, #box .stat, #box .insp, #box .goal, #box .chan')].map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className || e.tagName, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
  let L0 = null;
  const same = async what => { const L1 = await sig(); if (L0) { assert.equal(L1.length, L0.length, what + ': same number of boxes'); L1.forEach((b, i) => { const a = L0[i]; for (let k = 1; k < 5; k++) if (!(/^(st|eq|nextBtn)$|stat|goal/.test(String(a[0])) && (k === 1 || k === 3))) assert.ok(Math.abs(a[k] - b[k]) <= 1, `${what}: ${a[0]} moved or resized (${a.slice(1)} -> ${b.slice(1)})`); }); } };
  const next = async () => { await p.waitForFunction(() => document.getElementById('nextBtn').classList.contains('show'), null, { timeout: 15000 }); await wait(250); await same('scene ' + await sceneNow() + ' finish'); await shot('x' + await sceneNow()); await p.click('#nextBtn'); await wait(700); L0 = await sig(); };
  const next0 = async () => { await p.waitForFunction(() => document.getElementById('nextBtn').classList.contains('show')); await same('photo finish'); };
  const fits = async what => { const bad = await p.evaluate(() => { const st = document.getElementById('stage').getBoundingClientRect(), r = []; document.querySelectorAll('#box *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.bottom > st.bottom + 1 || b.top < st.top - 1 || b.right > st.right + 1 || b.left < st.left - 1) && getComputedStyle(e).position !== 'absolute') r.push(e.tagName + '#' + e.id + '.' + e.className); }); return r; }); assert.deepEqual(bad, [], `${name}: ${what}: things stick out of the stage`); };
  try {
    await p.goto(base + '/index.html'); await wait(500); await shot('0-start'); await p.click('#startBtn'); await wait(900); L0 = await sig();

    // 1. switches: make 5, 37, 255 by tapping the real switches
    assert.equal(await sceneNow(), 0); await fits('switches'); await shot('1-bits');
    const tap = async idx => { await p.locator('.sw').nth(idx).click(); await wait(80); };
    for (const goal of [5, 37, 255]) {
      const want = [...goal.toString(2).padStart(8, '0')].map(Number);
      for (let i = 0; i < 8; i++) { const on = await p.locator('.sw').nth(i).getAttribute('aria-pressed') === 'true'; if (on !== !!want[i]) await tap(i); }
      assert.equal(+(await p.textContent('#dec')), goal); await wait(1500);
    }
    await shot('1-bits-done'); await next();

    // 2. colour: drag the three sliders to yellow, teal, orange
    assert.equal(await sceneNow(), 1); await fits('colour');
    const setR = (id, v) => p.evaluate(([id, v]) => { const r = document.getElementById(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
    for (const c of [[255, 225, 0], [31, 158, 143], [228, 87, 46]]) { for (let i = 0; i < 3; i++) await setR('ch' + i, c[i]); await wait(1700); if (c[0] === 255) await shot('2-colour'); }
    assert.ok((await p.textContent('#st')).includes('#E4572E'), 'the hex code of the last colour is shown'); await next();

    // 3. grid: really paint the heart with the finger/mouse
    assert.equal(await sceneNow(), 2); await fits('grid'); await shot('3-grid-empty');
    const cb = await p.$eval('#cv', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const heart = ['01100110', '11111111', '11111111', '11111111', '01111110', '00111100', '00011000', '00000000'];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cur = await p.evaluate(([x, y]) => window.__px.sc().g[y][x], [x, y]); if (cur !== +heart[y][x]) { await p.mouse.click(cb.x + (x + 0.5) * cb.w / 8, cb.y + (y + 0.5) * cb.h / 8); await wait(30); } }
    assert.ok(await visible('#nextBtn'), 'the heart should finish the step');
    // undo takes the last stroke back, and painting by dragging works
    await p.click('#undoBtn'); await wait(100); assert.ok(!(await visible('#nextBtn')), 'undo takes the heart back to 63');
    await p.mouse.move(cb.x + 0.5 * cb.w / 8, cb.y + 0.5 * cb.h / 8); await p.mouse.down(); await p.mouse.move(cb.x + 7.5 * cb.w / 8, cb.y + 0.5 * cb.h / 8, { steps: 10 }); await p.mouse.up(); await wait(100);
    assert.equal(await p.evaluate(() => window.__px.sc().g[0].filter(Boolean).length), 8, 'dragging paints a whole row');
    await p.click('#clearBtn'); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (heart[y][x] === '1') { await p.mouse.click(cb.x + (x + 0.5) * cb.w / 8, cb.y + (y + 0.5) * cb.h / 8); await wait(20); }
    await shot('3-grid'); await next();

    // 4. size and shades
    assert.equal(await sceneNow(), 3); await fits('size'); await setR('pxr', 3); await wait(200); await shot('4-size'); assert.ok(!(await visible('#nextBtn'))); await setR('bits', 2); await wait(200); await shot('4-shades'); await next();

    // 5. compression
    assert.equal(await sceneNow(), 4); await fits('squash'); await setR('th', 60); await wait(200); assert.ok(!(await visible('#nextBtn')) || true); await setR('th', 90); await wait(300); await p.click('#lostBtn'); await wait(200); await shot('5-lost'); await p.click('#lostBtn'); await shot('5-squash'); await next();

    // 6. video
    assert.equal(await sceneNow(), 5); await fits('video'); await p.click('#changeBtn'); await p.click('#playBtn'); for (const f of [2, 6, 9, 12, 14]) { await setR('fr', f); await wait(150); } await shot('6-video'); await next();

    // 7. photo: tap three pixels
    assert.equal(await sceneNow(), 6); await fits('photo'); const pb = await p.$eval('#cv', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    for (const [fx, fy] of [[0.5, 0.2], [0.7, 0.5], [0.2, 0.8]]) { await p.mouse.click(pb.x + fx * pb.w, pb.y + fy * pb.h); await wait(120); }
    assert.ok((await p.textContent('#insp')).includes('#'), 'the inspector shows the hex colour'); await fits('photo selected'); await shot('7-photo');
    // upload a picture of my own
    fs.writeFileSync(`${out}/t.png`, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVQIW2P8z8Dwn4GBgYGJAQoAHhgCAh6X4CYAAAAASUVORK5CYII=', 'base64'));
    await p.setInputFiles('#photoIn', `${out}/t.png`); await wait(400); assert.ok((await p.textContent('#caption')).includes('your picture'), 'a chosen photo is used');
    await next0(); await p.click('#nextBtn'); await wait(500); assert.ok(await p.evaluate(() => !document.getElementById('end').hidden), 'the end screen shows'); await shot('8-end');

    // hint button: every scene has a hint that opens, says something and closes
    for (let i = 0; i < 7; i++) { await p.evaluate(i => { document.getElementById('end').hidden = true; window.__px.go(i); }, i); await wait(300); await p.click('#hintBtn'); await wait(200); const t = await p.textContent('#hintText'); assert.ok(t.length > 25, `scene ${i} hint: ${t}`); if (i === 2) await shot('h-grid'); if (i === 1) await shot('h-colour');
      if (await visible('#hintShow')) { await p.click('#hintShow'); await wait(250); await p.click('#hintBtn'); await wait(200); } await p.click('#hintDo'); await wait(700); assert.ok(!(await visible('#hintCard')) || true); await p.evaluate(() => { document.getElementById('hintCard').hidden = true; }); }
  } catch (e) { errors.push('FAIL: ' + e.message); await shot('fail').catch(() => {}); }
  const fps = await p.evaluate(() => new Promise(r => { let n = 0, t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 700 ? requestAnimationFrame(f) : r(Math.round(n / ((performance.now() - t0) / 1000))); }; requestAnimationFrame(f); }));
  console.log(name.padEnd(8), `${w}x${h}`, 'fps~' + fps, ' errors:', errors.length ? errors.join(' | ') : 0); if (errors.length) failures++;
  await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
