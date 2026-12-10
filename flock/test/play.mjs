// Run: (serve the flock/ folder, e.g. `python3 -m http.server 8123`) then
//      node test/play.mjs http://localhost:8123 [outDir]
// Plays the whole game at four screen sizes: no console errors allowed, one screenshot per scene.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // pre-installed globally
import fs from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123', out = process.argv[3] || './shots';
fs.mkdirSync(out, { recursive: true });
const sizes = [['phone-s', 360, 640, true], ['phone', 390, 844, true], ['tablet', 768, 1024, true], ['desktop', 1280, 720, false]];
const browser = await chromium.launch(); let failures = 0;

for (const [name, w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto(base + '/index.html'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/${name}-0-start.png` });
  await p.click('#startBtn', { force: true }); await p.waitForTimeout(1500);
  const shot = async n => p.screenshot({ path: `${out}/${name}-${n}.png` });
  const tap = async (x, y) => { await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(120); await p.mouse.up(); };
  const next = async () => { await p.waitForSelector('#nextBtn', { state: 'visible', timeout: 20000 }); await p.click('#nextBtn', { force: true }); await p.waitForTimeout(1300); };

  // 1 hook: three touches
  for (let i = 0; i < 3; i++) { await tap(w * (0.3 + i * 0.2), h * 0.5); await p.waitForTimeout(200); }
  await shot('1-hook'); await next();
  // 2 rule 1
  await shot('2a-rule1-before'); await p.click('#switchBtn', { force: true }); await p.waitForTimeout(4500); await shot('2b-rule1-on'); await next();
  // 3 rule 2
  await p.click('#switchBtn', { force: true }); await p.waitForTimeout(5000); await shot('3-rule2-on'); await next();
  // 4 rule 3 + payoff
  await p.click('#switchBtn', { force: true }); await p.waitForTimeout(2000); await shot('4a-flock-moment'); await p.waitForTimeout(3500); await shot('4b-flock'); await next();
  // 5 shark: drag through the rings
  await p.mouse.move(w * 0.5, h * 0.55); await p.mouse.down();
  for (let i = 0; i < 40; i++) { await p.mouse.move(w * (0.3 + 0.4 * Math.sin(i / 6)), h * (0.3 + 0.01 * i)); await p.waitForTimeout(30); }
  await shot('5-shark'); await p.mouse.up();
  await p.evaluate(() => window.__flock.go(5)); await p.waitForTimeout(1600);
  // 6 sandbox
  await shot('6a-sandbox');
  const presets = await p.$$('#panel .row:first-of-type .rbtn');
  if (presets[2]) { await presets[2].click({ force: true }); await p.waitForTimeout(3500); await shot('6b-streams'); }
  if (presets[0]) { await presets[0].click({ force: true }); await p.waitForTimeout(3500); await shot('6c-ball'); }
  await p.click('#nextBtn', { force: true }); await p.waitForTimeout(1400); await shot('7-end');

  const fps = await p.evaluate(() => window.__flock.fps());
  console.log(`${name.padEnd(8)} ${w}x${h}  fps~${fps.toFixed(0)}  errors: ${errors.length}`); errors.forEach(e => console.log('   ', e));
  failures += errors.length; await ctx.close();
}
await browser.close(); process.exit(failures ? 1 : 0);
