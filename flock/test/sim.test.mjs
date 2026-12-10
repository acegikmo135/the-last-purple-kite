// Run: node flock/test/sim.test.mjs
import assert from 'node:assert/strict';
import { Flock, metrics, DEFAULTS } from '../src/sim.js';

const run = (f, secs) => { for (let t = 0; t < secs * 60; t++) f.step(1 / 60); return metrics(f); };
const make = (rules, opts = {}) => { const f = new Flock({ count: 120, seed: 3, ...opts }); Object.assign(f.rules, rules); return f; };
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok -', name); };

test('rule 1 (separation) keeps fish apart', () => {
  const mk = rules => { const f = make(rules); f.p.wander = 0; f.p.minSpeed = 0; f.gather(400, 300, 20); f.vx.fill(0); f.vy.fill(0); return f; };
  const on = run(mk({ sep: 1 }), 6), off = run(mk({}), 6);
  console.log('     nearest-neighbour distance: on', on.nearest.toFixed(1), 'off', off.nearest.toFixed(1));
  assert.ok(on.nearest > off.nearest * 3, 'separation should spread a clump out');
  assert.ok(on.nearest > DEFAULTS.sepDist * 0.4, 'fish should end up roughly sepDist apart');
});

test('rule 2 (alignment) makes fish swim the same way', () => {
  const mk = rules => { const f = make(rules); f.spreadOut(); return f; };
  const on = run(mk({ sep: 1, ali: 1 }), 20), off = run(mk({ sep: 1 }), 20);
  console.log('     polarization: on', on.polarization.toFixed(2), 'off', off.polarization.toFixed(2));
  assert.ok(off.polarization < 0.3, 'random fish should not be aligned');
  assert.ok(on.polarization > off.polarization + 0.3, 'alignment should clearly raise polarization');
});

test('rule 3 (cohesion) pulls the flock together', () => {
  const mk = rules => { const f = make(rules); f.spreadOut(); return f; };
  const on = run(mk({ sep: 1, ali: 1, coh: 1 }), 20), off = run(mk({ sep: 1, ali: 1 }), 20);
  console.log('     spread: on', on.spread.toFixed(0), 'off', off.spread.toFixed(0));
  assert.ok(on.spread < off.spread * 0.8, 'cohesion should shrink the flock');
});

test('speed limit holds (and a shark makes fish faster)', () => {
  const f = make({ sep: 1, ali: 1, coh: 1 }); f.spreadOut(); run(f, 5);
  let max = 0; for (let i = 0; i < f.n; i++) max = Math.max(max, Math.hypot(f.vx[i], f.vy[i]));
  assert.ok(max <= DEFAULTS.cruise * 1.25 + 0.01, 'calm fish stay under the cruise limit, got ' + max);
  f.sharks = [{ x: f.ww / 2, y: f.wh / 2, r: 200 }]; run(f, 1);
  let fast = 0; for (let i = 0; i < f.n; i++) fast = Math.max(fast, Math.hypot(f.vx[i], f.vy[i]));
  assert.ok(fast > max && fast <= DEFAULTS.maxSpeed + 0.01, 'scared fish speed up but stay under maxSpeed, got ' + fast);
});

test('fish run away from a shark', () => {
  const f = make({ sep: 1, ali: 1, coh: 1 }); f.spreadOut(); run(f, 3);
  const m = metrics(f); f.sharks = [{ x: m.cx, y: m.cy, r: 120 }];
  const inside = () => { let c = 0; for (let i = 0; i < f.n; i++) if (Math.hypot(f.x[i] - m.cx, f.y[i] - m.cy) < 60) c++; return c; };
  const before = inside(); run(f, 1.5);
  assert.ok(inside() < before * 0.5 || before === 0, 'the shark should clear its surroundings');
});

test('same seed = same result (repeatable)', () => {
  const a = make({ sep: 1, ali: 1, coh: 1 }), b = make({ sep: 1, ali: 1, coh: 1 });
  run(a, 3); run(b, 3);
  for (let i = 0; i < a.n; i++) assert.equal(a.x[i], b.x[i]);
});

test('fish stay inside the sea', () => {
  const f = make({}); run(f, 20);
  for (let i = 0; i < f.n; i++) assert.ok(f.x[i] > -60 && f.x[i] < f.ww + 60 && f.y[i] > -60 && f.y[i] < f.wh + 60);
});

console.log(passed + ' tests passed');
