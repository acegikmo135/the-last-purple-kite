import assert from 'node:assert/strict';
import { C, dist, circleCross, solve, dop, fuzz, misfit, relativity, orbitError, rng } from '../src/lib.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('  ok -', name); };
t('two circles cross in two places that are the right distance from both centres', () => {
  const a = { x: 0, y: 0 }, b = { x: 10, y: 0 }, p = circleCross(a, 6, b, 8); assert.equal(p.length, 2);
  for (const q of p) { assert.ok(Math.abs(dist(q, a) - 6) < 1e-9); assert.ok(Math.abs(dist(q, b) - 8) < 1e-9); }
  assert.equal(circleCross(a, 1, b, 2).length, 0);
});
t('three exact distances give back the exact position', () => {
  const s = [{ x: 10, y: 10 }, { x: 90, y: 20 }, { x: 40, y: 85 }], me = { x: 52, y: 47 }, p = solve(s, s.map(q => dist(q, me)));
  assert.ok(dist(p, me) < 1e-6);
});
t('with a wrong clock, three towers give the right place AND the clock error', () => {
  const s = [{ x: 10, y: 10 }, { x: 90, y: 20 }, { x: 40, y: 85 }], me = { x: 52, y: 47 }, p = solve(s, s.map(q => dist(q, me) + 12), { clock: true });
  assert.ok(dist(p, me) < 1e-6 && Math.abs(p.b - 12) < 1e-6, JSON.stringify(p));
});
t('circles that are too big do not meet; the right size makes the misfit zero', () => {
  const s = [{ x: 22, y: 24 }, { x: 80, y: 30 }, { x: 48, y: 84 }], me = { x: 52, y: 52 }, d = s.map(q => dist(q, me));
  assert.ok(misfit(s, d.map(v => v + 12)) > 3); assert.ok(misfit(s, d) < 1e-6);
});
t('towers all on one side are poor, a spread triangle is good', () => {
  const me = { x: 50, y: 62 }, line = [{ x: 18, y: 20 }, { x: 30, y: 12 }, { x: 42, y: 22 }], tri = [{ x: 20, y: 25 }, { x: 80, y: 30 }, { x: 45, y: 90 }];
  assert.ok(dop(line, me) > 2.5, 'line ' + dop(line, me)); assert.ok(dop(tri, me) < 1.6, 'tri ' + dop(tri, me));
  const spread = c => Math.sqrt(c.reduce((s, p) => s + dist(p, me) ** 2, 0) / c.length);
  assert.ok(spread(fuzz(line, me, 1.5)) > 1.8 * spread(fuzz(tri, me, 1.5)), 'the cloud is much bigger for the line');
});
t('relativity: speed -7 us/day, gravity +46 us/day, net about +38 us/day, about 11 km of drift per day', () => {
  const r = relativity(); assert.ok(Math.abs(r.speed + 7.2) < 0.3, r.speed); assert.ok(Math.abs(r.gravity - 45.7) < 0.8, r.gravity); assert.ok(Math.abs(r.net - 38.5) < 0.8, r.net); assert.ok(r.driftKmPerDay > 10 && r.driftKmPerDay < 12.5, r.driftKmPerDay);
});
t('one nanosecond of timing is about 30 cm', () => { assert.ok(Math.abs(C * 1e-9 - 0.2998) < 0.001); });
t('satellites bunched together give a much worse fix than spread ones', () => {
  const bunched = orbitError(90, [70, 80, 90, 100, 110]);
  const good = orbitError(90, [30, 60, 90, 120, 150]); assert.ok(good.err < bunched.err, `${good.err} vs ${bunched.err}`);
  assert.ok(bunched.err > 25, 'bunched ' + bunched.err); assert.ok(good.err < 15, 'good ' + good.err);
});
t('too few satellites in view -> no fix', () => { assert.equal(orbitError(90, [270, 250, 290, 100, 80]).n >= 0, true); assert.equal(orbitError(90, [270, 250, 290, 300, 200]).err, Infinity); });
t('random numbers repeat for the same seed', () => { const a = rng(3), b = rng(3); assert.equal(a(), b()); });
console.log(n + ' tests passed');
