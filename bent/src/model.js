// ---------------------------------------------------------------------------
// model.js - the whole idea, as maths. No DOM in here, so it can be tested in node.
//
//   y = line(x) + bend1(x) + bend2(x) + ...
//   bend(x) = v * max(0, side * (x - where))
//
// A "bend" is exactly one ReLU neuron: flat on one side, a straight slope on the other.
// A tiny neural network (1 input, N hidden neurons, 1 output) is nothing more than this sum.
// ---------------------------------------------------------------------------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const linspace = (n) => Array.from({ length: n }, (_, i) => -1 + (2 * i) / (n - 1));

// curves to copy. x runs from -1 to 1.
export const TARGETS = {
  wave: x => 0.75 * Math.sin(2.6 * x),
  bumpy: x => 0.6 * Math.sin(4.6 * x) + 0.15 * x,
  wild: x => 0.55 * Math.sin(5.5 * x) + 0.25 * Math.sin(11 * x + 0.7),
  corner: x => 0.9 * Math.max(0, x - 0.1),                                  // flat, then up: exactly one bend
  zigzag: x => { const t = (x + 1) * 1.5; return 0.7 * (1 - 4 * Math.abs(t - Math.floor(t + 0.5))); },     // 3 sharp teeth
};

export class Model {
  constructor() { this.m = 0; this.b = 0; this.ns = []; }          // line: y = b + m*x. each neuron: {p: where, v: how much, s: +1/-1 side, off: bool}
  f(x) {
    let y = this.b + this.m * x;
    for (const n of this.ns) { if (n.off) continue; const t = n.s * (x - n.p); if (t > 0) y += n.v * t; }
    return y;
  }
  bendAt(i, x) { const n = this.ns[i], t = n.s * (x - n.p); return t > 0 ? n.v * t : 0; }
  clone() { const c = new Model(); c.m = this.m; c.b = this.b; c.ns = this.ns.map(n => ({ ...n })); return c; }
  setLineEnds(yl, yr) { this.m = (yr - yl) / 2; this.b = (yr + yl) / 2; }
  lineEnds() { return [this.b - this.m, this.b + this.m]; }
  add(p, v, s = 1) { this.ns.push({ p: clamp(p, -0.95, 0.95), v, s, off: false }); return this.ns.length - 1; }
  // N evenly spaced bends, all flat (v = 0): the starting point for training
  static evenly(n, line) {
    const md = new Model(); if (line) { md.m = line.m; md.b = line.b; }
    for (let i = 0; i < n; i++) md.add(-0.92 + (1.84 * i) / Math.max(1, n - 1), 0, 1);
    return md;
  }
}

// a "problem" = the curve we want to copy, sampled at xs
export function makeProblem(fn, n = 120) {
  const xs = linspace(n), ts = xs.map(fn);
  return problemFrom(xs, ts);
}
export function problemFrom(xs, ts) {
  const mean = ts.reduce((a, b) => a + b, 0) / ts.length;
  const sd = Math.max(0.15, Math.sqrt(ts.reduce((a, b) => a + (b - mean) ** 2, 0) / ts.length));
  return { xs, ts, sd };
}

// how close are we? 100 = perfect. (1 - error / spread of the curve)
export function match(model, prob) {
  let se = 0; const n = prob.xs.length;
  for (let i = 0; i < n; i++) { const e = model.f(prob.xs[i]) - prob.ts[i]; se += e * e; }
  return clamp(100 * (1 - Math.sqrt(se / n) / prob.sd), 0, 100);
}

// the best straight line (least squares): the honest answer to "how well can ONE line do?"
export function bestLine(prob) {
  const n = prob.xs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { const x = prob.xs[i], y = prob.ts[i]; sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx), b = (sy - m * sx) / n;
  return { m, b };
}

// where would one more bend help most? returns a bend that fixes `share` of the biggest gap.
export function suggestBend(model, prob, share = 1) {
  const n = prob.xs.length, r = prob.xs.map((x, i) => prob.ts[i] - model.f(x));
  let best = { gain: 0, p: 0, s: 1, v: 0.3 };
  for (let k = 0; k <= 40; k++) {
    const p = -0.9 + (1.8 * k) / 40;
    for (const s of [1, -1]) {
      let gr = 0, gg = 0;
      for (let i = 0; i < n; i++) { const t = s * (prob.xs[i] - p), g = t > 0 ? t : 0; gr += g * r[i]; gg += g * g; }
      if (gg < 1e-9) continue; const gain = (gr * gr) / gg;
      if (gain > best.gain) best = { gain, p, s, v: gr / gg };
    }
  }
  return { p: best.p, s: best.s, v: best.v * share };
}

// the best amount for EVERY neuron at once (the line and the hinges stay where they are).
// This is what the "ring" on the chart shows: pull a neuron's orange dot into its ring and that neuron is set right.
export function lsAmounts(model, prob, ridge = 1e-6) {
  const idx = []; model.ns.forEach((q, i) => { if (!q.off) idx.push(i); });
  const out = model.ns.map(q => q.v), K = idx.length; if (!K) return out;
  const n = prob.xs.length, cols = idx.map(i => { const q = model.ns[i]; return prob.xs.map(x => { const t = q.s * (x - q.p); return t > 0 ? t : 0; }); });
  const r = prob.xs.map((x, k) => prob.ts[k] - (model.b + model.m * x)), A = Array.from({ length: K }, () => new Float64Array(K + 1));
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) { let a = 0; for (let k = 0; k < n; k++) a += cols[i][k] * cols[j][k]; A[i][j] = a + (i === j ? ridge * n : 0); }
    let b = 0; for (let k = 0; k < n; k++) b += cols[i][k] * r[k]; A[i][K] = b;
  }
  for (let c = 0; c < K; c++) {                                              // plain Gaussian elimination: K is tiny
    let pv = c; for (let i = c + 1; i < K; i++) if (Math.abs(A[i][c]) > Math.abs(A[pv][c])) pv = i;
    [A[c], A[pv]] = [A[pv], A[c]]; if (Math.abs(A[c][c]) < 1e-12) continue;
    for (let i = c + 1; i < K; i++) { const f = A[i][c] / A[c][c]; for (let j = c; j <= K; j++) A[i][j] -= f * A[c][j]; }
  }
  const sol = new Array(K).fill(0);
  for (let i = K - 1; i >= 0; i--) { let a = A[i][K]; for (let j = i + 1; j < K; j++) a -= A[i][j] * sol[j]; sol[i] = Math.abs(A[i][i]) < 1e-12 ? 0 : a / A[i][i]; }
  idx.forEach((i, j) => { out[i] = clamp(sol[j], -9, 9); });
  return out;
}

// where should neuron i's hinge sit so that, with its amount set right, the curve matches best?
export function bestHinge(model, prob, i) {
  const t = model.clone(); let best = { p: t.ns[i].p, sc: -1 };
  for (let k = -95; k <= 95; k++) { t.ns[i].p = k / 100; const v = lsAmounts(t, prob); t.ns[i].v = v[i]; const sc = match(t, prob); if (sc > best.sc) best = { p: k / 100, sc, v: v[i] }; }
  return best;
}

// which places should the neurons go, one after another? Each pick is the spot that helps the joint fit most.
// ---- corners. A line plus N bends is a curve with N corners (kinks) and two ends. Its shape is fixed completely by the
// height of the curve at those N+2 places, so dragging a corner up or down is a clean, local move: only that corner moves.
export function targetAt(prob, x) {
  const f = clamp((x + 1) / 2, 0, 1) * (prob.xs.length - 1), i = Math.min(prob.xs.length - 2, Math.floor(f));
  return prob.ts[i] + (prob.ts[i + 1] - prob.ts[i]) * (f - i);
}
// the x of both ends and every corner, left to right; `order[j]` is the neuron that makes corner j+1
export function vertexXs(model) {
  const order = []; model.ns.forEach((n, i) => { if (!n.off) order.push(i); }); order.sort((a, b) => model.ns[a].p - model.ns[b].p);
  return { order, xs: [-1, ...order.map(i => model.ns[i].p), 1] };
}
// put the curve through the heights `ys` at those places: solves the line and every amount (a small linear system). false = could not (nothing changed)
export function setVertices(model, ys) {
  const { order, xs } = vertexXs(model), K = xs.length; if (ys.length !== K) return false;
  const A = xs.map((x, r) => { const row = new Float64Array(K + 1); row[0] = 1; row[1] = x; order.forEach((ni, c) => { const n = model.ns[ni], t = n.s * (x - n.p); row[2 + c] = t > 0 ? t : 0; }); row[K] = ys[r]; return row; });
  for (let c = 0; c < K; c++) {
    let pv = c; for (let i = c + 1; i < K; i++) if (Math.abs(A[i][c]) > Math.abs(A[pv][c])) pv = i;
    if (Math.abs(A[pv][c]) < 1e-9) return false; [A[c], A[pv]] = [A[pv], A[c]];
    for (let i = c + 1; i < K; i++) { const f = A[i][c] / A[c][c]; for (let j = c; j <= K; j++) A[i][j] -= f * A[c][j]; }
  }
  const u = new Array(K).fill(0);
  for (let i = K - 1; i >= 0; i--) { let a = A[i][K]; for (let j = i + 1; j < K; j++) a -= A[i][j] * u[j]; u[i] = a / A[i][i]; }
  if (!u.every(Number.isFinite)) return false;
  model.b = u[0]; model.m = u[1]; order.forEach((ni, c) => { model.ns[ni].v = u[2 + c]; }); return true;
}
// where to put corners so that corners-on-the-curve copies it best. The order is chosen so every extra corner helps.
export function planKnots(prob, N = 7, gap = 0.2) {
  const err = ks => {                                       // match % if the curve passes through the target at the ends and at ks
    const X = [-1, ...[...ks].sort((a, b) => a - b), 1]; let se = 0;
    prob.xs.forEach((x, k) => { let j = 0; while (j < X.length - 2 && x > X[j + 1]) j++; const t = (x - X[j]) / (X[j + 1] - X[j]); se += (targetAt(prob, X[j]) + (targetAt(prob, X[j + 1]) - targetAt(prob, X[j])) * t - prob.ts[k]) ** 2; });
    return 100 * (1 - Math.sqrt(se / prob.xs.length) / prob.sd);
  };
  let ks = Array.from({ length: N }, (_, i) => Math.round((-0.8 + (1.6 * i) / (N - 1)) * 20) / 20);
  for (let it = 0; it < 6; it++) for (let i = 0; i < N; i++) {
    let best = { p: ks[i], e: err(ks) }; const o = ks.filter((_, j) => j !== i);
    for (let pi = -90; pi <= 90; pi += 5) { const p = pi / 100; if (o.some(q => Math.abs(q - p) < gap - 1e-9)) continue; const e = err([...o, p]); if (e > best.e) best = { p, e }; }
    ks[i] = best.p;
  }
  const order = []; let cur = [...ks];                      // drop the least useful corner again and again: that gives the order to add them in
  while (cur.length) { let b = null; cur.forEach((_, i) => { const o = cur.filter((__, j) => j !== i), e = o.length ? err(o) : err([]); if (!b || e > b.e) b = { i, e }; }); order.unshift(cur[b.i]); cur.splice(b.i, 1); }
  return order.map(p => ({ p, s: p < 0 ? 1 : -1 }));
}

// the best amount for ONE neuron while every other neuron stays as it is (so moving it there can never make the match worse)
export function condAmount(model, prob, i) {
  const n = model.ns[i]; let a = 0, b = 0;
  prob.xs.forEach((x, k) => { const c = Math.max(0, n.s * (x - n.p)); a += (prob.ts[k] - model.f(x) + n.v * c) * c; b += c * c; });
  return b > 0 ? clamp(a / b, -9, 9) : n.v;
}
// ridge keeps the amounts modest, so every tip stays on the chart; tips are kept inside +-1.05
export function planNeurons(prob, line, N, ridge = 3e-4) {
  const m = new Model(); m.m = line.m; m.b = line.b; const plan = [];
  for (let k = 0; k < N; k++) {
    let best = null;
    for (let pi = -9; pi <= 9; pi++) for (const s of [1, -1]) {
      const t = m.clone(); t.add(pi / 10, 0, s); const w = lsAmounts(t, prob, ridge); t.ns.forEach((q, i) => { q.v = w[i]; }); const sc = match(t, prob);
      const onChart = t.ns.every(q => Math.abs(t.f(q.p + q.s * Math.min(0.4, Math.max(0.12, q.s > 0 ? 1 - q.p : q.p + 1)))) <= 1.05);
      if (onChart && (!best || sc > best.sc)) best = { sc, p: pi / 10, s, w };
    }
    m.add(best.p, 0, best.s); m.ns.forEach((q, i) => { q.v = best.w[i]; }); plan.push({ p: best.p, s: best.s });
  }
  return plan;
}

// "learning" = nudge every knob a tiny step downhill, again and again (Adam, a gentler gradient descent)
export class Trainer {
  constructor(model, prob, o = {}) {
    this.model = model; this.prob = prob; this.t = 0; this.loss = 0;
    this.lrV = o.lrV ?? 0.04; this.lrP = o.lrP ?? 0.004; this.lrL = o.lrL ?? 0.02;
    const k = 2 + 2 * model.ns.length; this.mom = new Float64Array(k); this.vel = new Float64Array(k);
  }
  step() {
    const { model: md, prob } = this, n = prob.xs.length, N = md.ns.length;
    const g = new Float64Array(2 + 2 * N); let se = 0;
    for (let i = 0; i < n; i++) {
      const x = prob.xs[i], e = md.f(x) - prob.ts[i]; se += e * e; const d = (2 * e) / n;
      g[0] += d; g[1] += d * x;
      for (let j = 0; j < N; j++) {
        const q = md.ns[j]; if (q.off) continue; const t = q.s * (x - q.p);
        if (t > 0) { g[2 + 2 * j] += d * t; g[3 + 2 * j] += d * q.v * -q.s; }
      }
    }
    this.t++; const b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, this.t), c2 = 1 - Math.pow(b2, this.t);
    const upd = (k, lr) => {
      this.mom[k] = b1 * this.mom[k] + (1 - b1) * g[k]; this.vel[k] = b2 * this.vel[k] + (1 - b2) * g[k] * g[k];
      return (lr * (this.mom[k] / c1)) / (Math.sqrt(this.vel[k] / c2) + 1e-8);
    };
    md.b -= upd(0, this.lrL); md.m -= upd(1, this.lrL);
    for (let j = 0; j < N; j++) {
      const q = md.ns[j]; if (q.off) continue;
      q.v -= upd(2 + 2 * j, this.lrV); q.p = clamp(q.p - upd(3 + 2 * j, this.lrP), -0.97, 0.97);
    }
    this.loss = se / n; return this.loss;
  }
  run(k) { for (let i = 0; i < k; i++) this.step(); return this.loss; }
}

// a hand-drawn stroke (any order, any loopiness) -> a clean curve y(x) over -1..1, or null if too short
export function strokeToProblem(points, n = 120) {
  if (points.length < 4) return null;
  let lo = Infinity, hi = -Infinity; for (const q of points) { lo = Math.min(lo, q.x); hi = Math.max(hi, q.x); }
  if (hi - lo < 0.5) return null;                                   // must cover at least a quarter of the width
  const xs = linspace(n), sum = new Float64Array(n), cnt = new Float64Array(n);
  for (const q of points) { const i = Math.round(((clamp(q.x, -1, 1) + 1) / 2) * (n - 1)); sum[i] += q.y; cnt[i]++; }
  const ys = new Array(n).fill(null); for (let i = 0; i < n; i++) if (cnt[i]) ys[i] = sum[i] / cnt[i];
  const known = []; for (let i = 0; i < n; i++) if (ys[i] !== null) known.push(i);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {                                     // fill the gaps with straight lines, keep the ends flat
    if (ys[i] !== null) { out[i] = ys[i]; continue; }
    let a = -1, b = -1; for (const k of known) { if (k < i) a = k; else { b = k; break; } }
    out[i] = a < 0 ? ys[b] : b < 0 ? ys[a] : ys[a] + ((ys[b] - ys[a]) * (i - a)) / (b - a);
  }
  const sm = out.map((_, i) => { let s = 0, c = 0; for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < n) { s += out[j]; c++; } } return s / c; });
  return problemFrom(xs, sm.map(v => clamp(v, -1.15, 1.15)));
}
