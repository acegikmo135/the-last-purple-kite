// Run: serve the bent/ folder (python3 -m http.server 8124) then  node test/play.mjs http://localhost:8124 [outDir]
// Plays the whole thing with real pointer events at four screen sizes. No console errors allowed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:8124', out = process.argv[3] || './shots'; fs.mkdirSync(out, { recursive: true });
const sizes = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const browser = await chromium.launch(); let failures = 0;
for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` });
  const wait = ms => p.waitForTimeout(ms);
  const sceneNow = () => p.evaluate(() => window.__bent.S.i);
  const score = () => p.evaluate(() => window.__bent.score());
  const box = () => p.$eval('#plot', el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const pt = async (b, x, y) => ({ x: b.x + 30 + ((x + 1) / 2) * (b.w - 60), y: b.y + 20 + ((1.25 - y) / 2.5) * (b.h - 40) });
  const dragData = async (a, z) => { const bx = await box(); await dragTo(await pt(bx, a.x, a.y), await pt(bx, z.x, z.y)); };
  const dragTo = async (a, z) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(z.x, z.y, { steps: 10 }); await p.mouse.up(); await wait(120); };
  const visible = sel => p.$eval(sel, el => getComputedStyle(el).display !== 'none');
  const next = async () => { await p.waitForFunction(() => getComputedStyle(document.getElementById('nextBtn')).display !== 'none', null, { timeout: 90000 }); await p.click('#nextBtn', { force: true }); await wait(700); };

  await p.goto(base + '/index.html'); await wait(500); await shot('0-start');
  await p.click('#startBtn', { force: true }); await wait(1000);

  // 1. hook: drag the line ends around until the reveal
  let b = await box(); assert.equal(await sceneNow(), 0);
  for (let k = 0; k < 4; k++) { const l = await p.evaluate(() => window.__bent.S.model.lineEnds()); await dragTo(await pt(b, -1, l[0]), await pt(b, -1, k % 2 ? 0.5 : -0.3)); }
  await shot('1-line'); await next();
  // 2. the neuron machine: multiply, add, cut. Each step is gated on actually moving a slider.
  assert.equal(await sceneNow(), 1); const setR = (id, v) => p.evaluate(([id, v]) => { const r = document.getElementById(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  await next(); await setR('wRange', 1.6); await shot('2a-multiply'); await next(); await setR('bRange', -0.3); await shot('2b-add'); await next(); await setR('bRange', -0.4); await shot('2c-cut');
  assert.ok(await p.evaluate(() => document.getElementById('formula').textContent.includes('max(0')), 'the formula should show the cut'); await next();
  // 3. one neuron: press +Neuron, then really drag the white dot and the orange dot into their rings
  assert.equal(await sceneNow(), 2); b = await box();
  const guide = () => p.evaluate(() => window.__bent.guide()), handles = () => p.evaluate(() => { const { plot, S } = window.__bent; return plot.handles(S.model, { lineHandles: false, bendHandles: true, sel: S.sel }); });
  await p.click('#addBtn', { force: true }); await wait(400);
  let g = await guide(); assert.ok(g && g.hring, 'a ring should show where the white dot goes'); let hs = await handles(); const hinge = hs.find(h => h.kind === 'hinge');
  await shot('2-onebend'); await dragData(hinge, g.hring); await wait(200);
  g = await guide(); assert.ok(g.ring, 'after the hinge is placed, a ring should show where the orange dot goes'); hs = await handles(); const tip = hs.find(h => h.kind === 'tip');
  const sBefore = await score(); await dragData(tip, g.ring); await wait(300); assert.ok(await score() > sBefore + 5, 'the orange dot should help');
  await p.click('#undoBtn', { force: true }); await wait(150); assert.ok(Math.abs(await score() - sBefore) < 0.01, 'undo should take the orange drag back');
  g = await guide(); hs = await handles(); await dragData(hs.find(h => h.kind === 'tip'), g.ring); await wait(300);
  assert.ok(await score() > 97, 'dragging both dots into their rings should copy the corner exactly (got ' + await score() + ')');
  assert.ok(await visible('#nextBtn'), 'Next should appear'); await shot('2c-corner'); await next();
  // 4. many neurons: every neuron is a corner. Really drag each dot onto its ring; a drag moves only that corner.
  assert.equal(await sceneNow(), 3); b = await box();
  const vh = () => p.evaluate(() => { const { plot, S } = window.__bent; return plot.handles(S.model, { vertexHandles: true, sel: S.sel }); });
  const settle = async () => { let n = 0; for (let t = 0; t < 30; t++) { const g2 = await guide(), r = g2.rings.find(q => !q.snap); if (!r) return n; const h = (await vh()).find(q => Math.abs(q.x - r.x) < 1e-6); assert.ok(h, 'a corner handle sits under every ring'); await dragData(h, r); n++; } throw new Error('rings never settled'); };
  let last = await score(), drags = await settle(), adds = 0; assert.ok(drags <= 3, 'two ends need about two drags (' + drags + ')'); last = await score();
  while (last < 85 && adds < 7) {
    const k0 = await p.evaluate(() => window.__bent.S.model.ns.length), s0 = await score(); await p.click('#addBtn', { force: true }); adds++; await wait(200);
    assert.equal(await p.evaluate(() => window.__bent.S.model.ns.length), k0 + 1); assert.ok(Math.abs(await score() - s0) < 0.01, 'a new corner starts on the line, so nothing changes');
    drags += await settle(); const now = await score(); assert.ok(now >= last - 0.6, `every corner should help (${last} -> ${now})`); last = now;
  }
  console.log('  many: ' + adds + ' corners, ' + drags + ' real drags -> ' + Math.round(last) + '%'); assert.ok(last >= 85, 'corners dragged onto the curve should reach 85% (got ' + last + ')');
  await wait(400); assert.ok(await visible('#nextBtn'), 'Next should appear'); await shot('3-many');
  // undo takes the last drag back; Tune all puts everything on the curve
  { const h = (await vh())[2], before = await score(); await dragData(h, { x: h.x, y: h.y - 0.35 }); await wait(150); assert.ok(await score() < before - 1, 'pulling a corner off should hurt');
    await p.click('#undoBtn', { force: true }); await wait(150); assert.ok(Math.abs(await score() - before) < 0.01, 'undo should put the corner back'); 
    await dragData((await vh())[2], { x: h.x, y: h.y - 0.35 }); await p.click('#tuneBtn', { force: true }); await wait(1300); assert.ok(await score() >= before - 0.01, 'Tune all puts every corner on the curve'); }
  // the hint knows what you are doing: pull one off, ask, and "Do this step" puts it back
  { const h = (await vh())[3]; await dragData(h, { x: h.x, y: h.y + 0.4 }); const bad = await score(); await p.click('#hintBtn', { force: true }); await wait(250);
    assert.ok((await p.$eval('#hintText', e => e.textContent)).includes('Drag the orange dot'), 'hint should say what to do next'); await p.click('#hintShow', { force: true }); await wait(300);
    await p.click('#hintBtn', { force: true }); await wait(250); await p.click('#hintDo', { force: true }); await wait(1200); assert.ok(await score() > bad + 0.5, 'Do this step should fix a corner'); }
  // the Hint button: opens a card with text, and "Do it for me" really does it
  await p.click('#hintBtn', { force: true }); await wait(250); assert.ok(await visible('#hintCard'), 'the hint card should open'); assert.ok((await p.$eval('#hintText', e => e.textContent)).length > 40); await shot('3h-hint');
  await p.click('#hintClose', { force: true }); await wait(150); assert.ok(!(await visible('#hintCard')), 'the hint card should close'); await next();
  // 5. inside: tap two bends in the network picture
  assert.equal(await sceneNow(), 4); const nb = await p.$eval('#net', el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y }; });
  const nodes = await p.evaluate(() => window.__bent.net.nodes.slice(0, 2).map(n => ({ x: n.x, y: n.y })));
  for (const n of nodes) { await p.mouse.click(nb.x + n.x, nb.y + n.y); await wait(250); }
  assert.ok(await p.evaluate(() => window.__bent.S.model.ns.some(n => n.off)), 'tapping a bend should switch it off'); await shot('4-inside'); await next();
  // 5. learn
  assert.equal(await sceneNow(), 5); await p.click('#learnBtn', { force: true }); await wait(1500); await shot('5-learning'); await next();
  // 6. sandbox: draw a curve with the pointer, change bends
  assert.equal(await sceneNow(), 6); b = await box(); const stroke = [];
  for (let i = 0; i <= 30; i++) { const x = -0.95 + (1.9 * i) / 30; stroke.push(await pt(b, x, 0.6 * Math.sin(7 * x))); }
  await p.mouse.move(stroke[0].x, stroke[0].y); await p.mouse.down(); for (const q of stroke) await p.mouse.move(q.x, q.y); await p.mouse.up(); await wait(2500);
  assert.ok(await score() > 60, 'it should learn the drawn curve'); await shot('6-sandbox');
  await p.evaluate(() => { const r = document.getElementById('bendsRange'); r.value = 3; r.dispatchEvent(new Event('input')); }); await wait(1800); const few = await score();
  await p.evaluate(() => { const r = document.getElementById('bendsRange'); r.value = 20; r.dispatchEvent(new Event('input')); }); await wait(3500); const many = await score();
  assert.ok(many > few, `more bends should fit better (${few} vs ${many})`); await shot('6b-bends');
  await p.click('#zigBtn', { force: true }); await wait(2500); await shot('6c-zigzag');
  await p.click('#nextBtn', { force: true }); await wait(900); await shot('7-end');
  const fps = await p.evaluate(() => new Promise(r => { let n = 0, t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 1000) r(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log(`${name.padEnd(8)} ${w}x${h}  fps~${fps}  errors: ${errors.length}`); errors.forEach(e => console.log('   ', e)); failures += errors.length; await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
