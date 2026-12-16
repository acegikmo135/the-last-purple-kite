// Run: serve gps/ (python3 -m http.server 8141) then  node test/play.mjs http://localhost:8141 shots
// Plays every step with real pointer events at four screen sizes. No console errors allowed. Also checks nothing moves around.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8141', out = process.argv[3] || './shots'; fs.mkdirSync(out, { recursive: true });
const ALL = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const sizes = process.env.ONLY ? ALL.filter(s => process.env.ONLY.split(',').includes(s[0])) : ALL;
const browser = await chromium.launch(); let failures = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), wait = ms => p.waitForTimeout(ms);
  const cvBox = () => p.$eval('#cv', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const scr = async (wx, wy) => { const b = await cvBox(), v = await p.evaluate(() => ({ s: 0 })); return { b }; };
  const world = (b, x, y) => { const s = Math.min(b.w, b.h) * 0.94 / 100; return { x: b.x + b.w / 2 + (x - 50) * s, y: b.y + b.h / 2 + (y - 50) * s }; };
  const step = () => p.evaluate(() => window.__gps.S.i), done = () => p.evaluate(() => !document.getElementById('next').disabled);
  const drag = async (a, b2, steps = 12) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b2.x, b2.y, { steps }); await p.mouse.up(); await wait(60); };
  const shiftCheck = async what => { const r = await p.evaluate(() => ['#sheet', '#title', '#text', '#ctl', '#status', '#next'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(b.top), Math.round(b.height)]; })); return r; };
  const fits = async what => { const bad = await p.evaluate(() => { const r = []; const vw = innerWidth, vh = innerHeight; document.querySelectorAll('#sheet *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > vw + 1 || b.bottom > vh + 1 || b.left < -1)) r.push((e.id || e.className || e.tagName) + ' ' + Math.round(b.right) + 'x' + Math.round(b.bottom)); }); const s = document.getElementById('sheet'); if (s.scrollHeight > s.clientHeight + 1 && innerWidth < 860) r.push('sheet scrolls'); return r; }); assert.equal(bad.length, 0, what + ': ' + bad.join(', ')); };
  try {
    await p.goto(base + '/index.html'); await wait(400); await shot('0-start'); await p.click('#startBtn'); await wait(700);

    // 1. ping, then pin three spots on the ring
    assert.equal(await step(), 0); await fits('ping'); const before = await shiftCheck();
    await p.click('#pingBtn'); await p.waitForFunction(() => window.__gps.st.arrived, null, { timeout: 8000 }); await wait(200); assert.deepEqual(await shiftCheck(), before, 'ping must not move the layout');
    const b = await cvBox(), L = await p.evaluate(() => window.__gps.st.L), r0 = await p.evaluate(() => window.__gps.st.r0);
    for (const ang of [0.2, 1.6, 3.4]) { const pin = await p.evaluate(() => window.__gps.st.pin); const s = Math.min(b.w, b.h) * 0.94 / 100; await drag(world(b, pin.x, pin.y), world(b, L.x + Math.cos(ang) * r0, L.y + Math.sin(ang) * r0)); }
    await shot('1-ping'); assert.ok(await done(), 'three spots on the ring finish step 1'); await p.click('#next'); await wait(400);

    // 2. add towers, drag them apart
    assert.equal(await step(), 1); await fits('circles'); await p.click('#addBtn'); await p.click('#addBtn'); await wait(150); await shot('2-bunched'); assert.ok(!(await done()), 'bunched towers are not good enough');
    const b2 = await cvBox(); const targets = [[16, 20], [86, 30], [44, 90]];
    for (let i = 0; i < 3; i++) { const t = await p.evaluate(i => window.__gps.st.tw[i], i); await drag(world(b2, t.x, t.y), world(b2, targets[i][0], targets[i][1])); }
    await shot('2-spread'); assert.ok(await done(), 'spread towers finish step 2'); await p.click('#next'); await wait(400);

    // 3. clock knob
    assert.equal(await step(), 2); await fits('clock'); await p.fill('#clk', '0'); await shot('3-clock-bad'); assert.ok(!(await done()));
    await p.evaluate(() => { const r = document.getElementById('clk'); r.value = 12; r.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(150); await shot('3-clock-good'); assert.ok(await done(), 'right clock finishes step 3'); await p.click('#next'); await wait(400);

    // 4. orbit: spread the satellites
    assert.equal(await step(), 3); await fits('space'); await wait(200); await shot('4-bunched'); assert.ok(!(await done()));
    const geo = await p.evaluate(() => { const c = document.getElementById('cv').getBoundingClientRect(), s = (Math.min(c.width, c.height) * 0.47) / (26571 * 1.04); return { cx: c.x + c.width / 2, cy: c.y + c.height / 2, s }; });
    const orb = deg => ({ x: geo.cx + 26571 * geo.s * Math.cos(deg * Math.PI / 180), y: geo.cy - 26571 * geo.s * Math.sin(deg * Math.PI / 180) });
    const cur = await p.evaluate(() => [...window.__gps.st.sats]); const goal = [35, 62, 90, 118, 145];
    for (let i = 0; i < 5; i++) await drag(orb(cur[i]), orb(goal[i]), 8);
    await shot('4-spread'); assert.ok(await done(), 'spread satellites finish step 4: ' + await p.textContent('#status')); await p.click('#next'); await wait(400);

    // 5. Einstein: guess, switch off, drag days
    assert.equal(await step(), 4); await fits('einstein'); await shot('5-guess'); await p.click('#ctl button:nth-child(3)'); await wait(150); const b5 = await shiftCheck();
    await p.click('#fixBtn'); await p.evaluate(() => { const r = document.getElementById('dy'); r.value = 1.5; r.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200); await shot('5-drift'); assert.ok(await done(), 'drift finishes step 5'); await fits('einstein after'); await p.click('#next'); await wait(500);

    // 6. end
    assert.equal(await step(), 5); await fits('end'); await wait(1500); await shot('6-end');
    // hint button on a middle step
    await p.evaluate(() => window.__gps.go(1)); await wait(200); await p.click('#hintBtn'); assert.ok((await p.textContent('#tip')).length > 10, 'hint shows words');
    // back works
    await p.click('#back'); await wait(200); assert.equal(await step(), 0);
  } catch (e) { errors.push('FAIL: ' + e.message); await shot('fail').catch(() => {}); }
  console.log(name.padEnd(8), `${w}x${h}`, ' errors:', errors.length ? errors.join(' | ') : 0); if (errors.length) failures++;
  await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
