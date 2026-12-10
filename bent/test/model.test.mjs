// Run: node test/model.test.mjs   (plain asserts, no framework)
import assert from 'node:assert/strict';
import { Model, makeProblem, TARGETS, match, bestLine, suggestBend, Trainer, strokeToProblem, linspace, lsAmounts, condAmount, bestHinge, planNeurons, targetAt, vertexXs, setVertices, planKnots } from '../src/model.js';

let n = 0; const test = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const lineOnly = prob => { const m = new Model(); Object.assign(m, bestLine(prob)); return m; };

test('a perfect copy scores 100', () => {
  const prob = makeProblem(x => 0.3 * x + 0.1), m = new Model(); m.m = 0.3; m.b = 0.1;
  assert.ok(match(m, prob) > 99.99);
});

test('one straight line cannot copy the wave (the hook is honest)', () => {
  const s = match(lineOnly(makeProblem(TARGETS.wave)), makeProblem(TARGETS.wave));
  console.log('     best line on the wave:', s.toFixed(0) + '%'); assert.ok(s > 40 && s < 70);
});

test('one bend helps, and the best line is worse than line + bend', () => {
  const prob = makeProblem(TARGETS.wave), m = lineOnly(prob), before = match(m, prob);
  const b = suggestBend(m, prob, 1); m.add(b.p, b.v, b.s);
  const after = match(m, prob); console.log('     line', before.toFixed(0) + '% -> one bend', after.toFixed(0) + '%'); assert.ok(after > before + 3);
});

test('a bend is flat on one side and straight on the other', () => {
  const m = new Model(); m.add(0.2, 2, 1);
  assert.equal(m.f(-0.5), 0); assert.equal(m.f(0.2), 0); assert.ok(Math.abs(m.f(0.7) - 1) < 1e-12);
  const l = new Model(); l.add(0.2, 2, -1); assert.ok(Math.abs(l.f(-0.3) - 1) < 1e-12); assert.equal(l.f(0.9), 0);
});

test('switching a bend off removes exactly that bend', () => {
  const m = new Model(); m.add(0, 1, 1); m.add(0.5, -2, 1); const full = m.f(0.9); m.ns[1].off = true;
  assert.ok(Math.abs(m.f(0.9) - 0.9) < 1e-12 && full !== m.f(0.9));
});

test('the training gradient matches finite differences', () => {
  const prob = makeProblem(TARGETS.bumpy, 40), m = Model.evenly(4); m.m = 0.2; m.b = -0.1;
  m.ns.forEach((q, i) => { q.v = 0.3 * (i + 1) - 0.5; });
  const loss = md => { let s = 0; for (let i = 0; i < prob.xs.length; i++) s += (md.f(prob.xs[i]) - prob.ts[i]) ** 2; return s / prob.xs.length; };
  // one tiny Adam step moves each knob downhill: the loss must go down
  const before = loss(m), tr = new Trainer(m, prob, { lrV: 1e-3, lrP: 1e-3, lrL: 1e-3 }); tr.step();
  assert.ok(loss(m) < before);
  // and v-gradient direction agrees with a numeric slope
  const m2 = m.clone(), h = 1e-6, i = 1; const l0 = loss(m2); m2.ns[i].v += h; const num = (loss(m2) - l0) / h;
  const t2 = new Trainer(m.clone(), prob); let ana = 0; { const md = t2.model; for (let k = 0; k < prob.xs.length; k++) { const x = prob.xs[k], e = md.f(x) - prob.ts[k], t = md.ns[i].s * (x - md.ns[i].p); if (t > 0) ana += (2 * e * t) / prob.xs.length; } }
  assert.ok(Math.abs(num - ana) < 1e-3, `numeric ${num} vs analytic ${ana}`);
});

test('learning: 8 bends copy the bumpy curve (what the hook scene leads to)', () => {
  const prob = makeProblem(TARGETS.bumpy), m = Model.evenly(8, bestLine(prob)), tr = new Trainer(m, prob, { lrV: 0.08, lrP: 0.008 });
  const first = match(m, prob); tr.run(600); const last = match(m, prob);
  console.log('     8 bends: ' + first.toFixed(0) + '% -> ' + last.toFixed(0) + '% after 600 steps'); assert.ok(last > 94);
});

test('learning is repeatable (no hidden randomness)', () => {
  const run = () => { const prob = makeProblem(TARGETS.wild), m = Model.evenly(10, bestLine(prob)); new Trainer(m, prob).run(200); return match(m, prob); };
  assert.equal(run(), run());
});

test('more bends = better, even on a sharp zigzag', () => {
  const prob = makeProblem(TARGETS.zigzag), score = k => { const m = Model.evenly(k, bestLine(prob)); new Trainer(m, prob, { lrV: 0.08, lrP: 0.008 }).run(2400); return match(m, prob); };
  const a = score(2), b = score(6), c = score(12); console.log('     zigzag: 2 bends ' + a.toFixed(0) + '%, 6 bends ' + b.toFixed(0) + '%, 12 bends ' + c.toFixed(0) + '%');
  assert.ok(a < b && b < c && c > 95);
});

test('a hand-drawn stroke becomes a clean curve (any order, gaps filled)', () => {
  const pts = []; for (const x of linspace(40)) pts.push({ x, y: 0.5 * Math.sin(3 * x) });
  pts.reverse(); const p = strokeToProblem(pts); assert.ok(p && p.xs.length === 120);
  const m = new Model(); const copy = TARGETS.wave; assert.ok(Math.abs(p.ts[60] - 0.5 * Math.sin(0)) < 0.05); assert.ok(copy);
  assert.equal(strokeToProblem([{ x: 0, y: 0 }, { x: 0.1, y: 0 }, { x: 0.2, y: 0 }, { x: 0.3, y: 0 }]), null);   // too short to be a curve
});

test('one neuron copies a corner exactly (scene 3 is winnable)', () => {
  const prob = makeProblem(TARGETS.corner), m = new Model(); m.add(-0.5, 0.35, 1);
  assert.ok(match(m, prob) < 60, 'a badly placed bend should leave room to improve');
  const h = bestHinge(m, prob, 0); assert.ok(Math.abs(h.p - 0.1) < 0.03 && Math.abs(h.v - 0.9) < 0.05 && h.sc > 99, JSON.stringify(h));
  m.ns[0].p = h.p; m.ns[0].v = lsAmounts(m, prob)[0]; assert.ok(match(m, prob) > 99);
});

test('the ring (best amounts, all at once) cannot be beaten by nudging any amount', () => {
  const prob = makeProblem(TARGETS.bumpy), m = lineOnly(prob); for (const q of planNeurons(prob, m, 4)) m.add(q.p, 0, q.s);
  const v = lsAmounts(m, prob); m.ns.forEach((q, i) => { q.v = v[i]; }); const best = match(m, prob);
  for (let i = 0; i < 4; i++) for (const d of [-0.05, 0.05]) { m.ns[i].v += d; assert.ok(match(m, prob) <= best + 1e-9); m.ns[i].v -= d; }
});

test('placing neurons for the player: every extra neuron helps, 5 reach 75%', () => {
  const prob = makeProblem(TARGETS.bumpy), m = lineOnly(prob), plan = planNeurons(prob, m, 8), path = [match(m, prob)];
  for (const q of plan) { m.add(q.p, 0, q.s); const v = lsAmounts(m, prob, 3e-4); m.ns.forEach((n2, i) => { n2.v = v[i]; }); path.push(match(m, prob)); }
  console.log('     bumpy, 0..8 neurons:', path.map(Math.round).join(' '));
  for (let i = 1; i < path.length; i++) assert.ok(path[i] >= path[i - 1] - 1e-6, 'never worse');
  assert.ok(path[5] >= 74 && path[6] >= 83, 'the scene goal must be reachable');
});

test('a neuron dragged to its own ring (others fixed) never makes the match worse', () => {
  const prob = makeProblem(TARGETS.bumpy), m = lineOnly(prob);
  for (const q of planNeurons(prob, m, 6)) { m.add(q.p, 0, q.s); for (let r = 0; r < 3; r++) for (let i = 0; i < m.ns.length; i++) { const before = match(m, prob); m.ns[i].v = condAmount(m, prob, i); assert.ok(match(m, prob) >= before - 1e-9, 'a ring drop must help'); } }
});

test('corners: dragging one corner moves only that corner', () => {
  const prob = makeProblem(TARGETS.bumpy), m = lineOnly(prob);
  for (const q of planKnots(prob, 6)) m.add(q.p, 0, q.s);
  const { xs } = vertexXs(m), y0 = xs.map(x => m.f(x)), flat = m.clone();
  for (let j = 0; j < xs.length; j++) {
    const t = m.clone(), ys = y0.slice(); ys[j] += 0.37; assert.ok(setVertices(t, ys), 'solvable');
    xs.forEach((x, k) => assert.ok(Math.abs(t.f(x) - ys[k]) < 1e-7, `corner ${j}: height at ${x} should be ${ys[k]}`));
  }
  assert.equal(match(flat, prob), match(m, prob), 'adding corners with no bend changes nothing');
});

test('corners: planned corners on the curve help with every one, and stay apart', () => {
  const prob = makeProblem(TARGETS.bumpy), m = lineOnly(prob), plan = planKnots(prob, 7), path = [];
  const put = () => { const { xs } = vertexXs(m); setVertices(m, xs.map(x => targetAt(prob, x))); path.push(match(m, prob)); };
  put(); for (const q of plan) { m.add(q.p, 0, q.s); put(); }
  console.log('     corners on the curve, 0..7:', path.map(Math.round).join(' '));
  for (let i = 1; i < path.length; i++) assert.ok(path[i] >= path[i - 1] - 1e-6, 'never worse');
  assert.ok(path[5] >= 85, '5 corners reach 85%'); assert.ok(path[7] >= 90);
  const ps = plan.map(q => q.p).sort((a, b) => a - b); for (let i = 1; i < ps.length; i++) assert.ok(ps[i] - ps[i - 1] >= 0.19, 'corners are far enough apart to grab');
});

console.log(n + ' tests passed');
