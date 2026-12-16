// lib.js - the maths of "How GPS finds you". No page code, so it can be tested in node.
export const C = 299792458;                      // speed of light, m/s
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// small seedable random numbers (so the "fuzz" cloud does not flicker while you drag)
export function rng(seed = 1) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function gauss(r) { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// where do two circles cross? (0, 1 or 2 points)
export function circleCross(a, ra, b, rb) {
  const d = dist(a, b); if (d === 0 || d > ra + rb || d < Math.abs(ra - rb)) return [];
  const x = (d * d + ra * ra - rb * rb) / (2 * d), h = Math.sqrt(Math.max(0, ra * ra - x * x));
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, px = a.x + ux * x, py = a.y + uy * x;
  return h < 1e-9 ? [{ x: px, y: py }] : [{ x: px - uy * h, y: py + ux * h }, { x: px + uy * h, y: py - ux * h }];
}

// solve a small n x n system (Gaussian elimination)
function solveLin(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    if (Math.abs(M[p][i]) < 1e-12) return null; [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; } return x;
}
function invert(A) { const n = A.length, cols = []; for (let j = 0; j < n; j++) { const e = Array(n).fill(0); e[j] = 1; const c = solveLin(A, e); if (!c) return null; cols.push(c); } return A.map((_, i) => cols.map(c => c[i])); }
function normal(rows) { const n = rows[0].length, N = Array.from({ length: n }, () => Array(n).fill(0)); for (const r of rows) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) N[i][j] += r[i] * r[j]; return N; }

// Gauss-Newton: find the position (and, if clock is true, the phone's clock error) that best fits the measured distances.
export function solve(sats, ranges, { clock = false, start = null, iters = 12 } = {}) {
  let x = start ? start.x : sats.reduce((s, p) => s + p.x, 0) / sats.length, y = start ? start.y : sats.reduce((s, p) => s + p.y, 0) / sats.length, b = 0;
  for (let it = 0; it < iters; it++) {
    const rows = [], res = [];
    sats.forEach((s, i) => { const d = Math.max(1e-9, Math.hypot(x - s.x, y - s.y)); rows.push(clock ? [(x - s.x) / d, (y - s.y) / d, 1] : [(x - s.x) / d, (y - s.y) / d]); res.push(ranges[i] - d - (clock ? b : 0)); });
    const N = normal(rows), g = N.map((_, i) => rows.reduce((s, r, k) => s + r[i] * res[k], 0)), step = solveLin(N, g); if (!step) return null;
    x += step[0]; y += step[1]; if (clock) b += step[2];
    if (Math.hypot(step[0], step[1]) < 1e-9) break;
  }
  return { x, y, b };
}
// how much do tiny timing errors get stretched into position errors? (dilution of precision). Infinity = hopeless.
export function dop(sats, at, { clock = false } = {}) {
  if (sats.length < (clock ? 3 : 2)) return Infinity;
  const rows = sats.map(s => { const d = Math.hypot(at.x - s.x, at.y - s.y) || 1; return clock ? [(at.x - s.x) / d, (at.y - s.y) / d, 1] : [(at.x - s.x) / d, (at.y - s.y) / d]; });
  const inv = invert(normal(rows)); if (!inv) return Infinity; const t = inv[0][0] + inv[1][1]; return t > 0 ? Math.sqrt(t) : Infinity;
}
// a cloud of where the phone *thinks* it is when every distance is a little bit wrong
export function fuzz(sats, truth, sigma, n = 70, seed = 7, opts = {}) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) { const ranges = sats.map(s => dist(s, truth) + gauss(r) * sigma), p = solve(sats, ranges, { start: truth, ...opts }); if (p && isFinite(p.x) && isFinite(p.y)) out.push(p); }
  return out;
}
// how badly do circles of the given radii fail to meet? (root-mean-square misfit at the best position)
export function misfit(sats, radii) {
  const p = solve(sats, radii, { iters: 25 }); if (!p) return Infinity;
  return Math.sqrt(sats.reduce((s, q, i) => s + (Math.hypot(p.x - q.x, p.y - q.y) - radii[i]) ** 2, 0) / sats.length);
}

// ---- Einstein's tax -------------------------------------------------------------------------------------------------
const GM = 3.986004418e14, RE = 6371e3 /* surface (close enough to the geoid for this) */, RS = 26571e3 /* GPS orbit radius */;
export function relativity() {
  const v = Math.sqrt(GM / RS), day = 86400;
  const speed = -(v * v) / (2 * C * C) * day * 1e6;                          // microseconds per day (moving clocks tick slower)
  const gravity = (GM / (C * C)) * (1 / RE - 1 / RS) * day * 1e6;            // microseconds per day (weaker gravity, faster ticks)
  const net = speed + gravity;
  return { v, speed, gravity, net, driftKmPerDay: (net * 1e-6) * C / 1000 };
}

// ---- the orbit view -------------------------------------------------------------------------------------------------
export const EARTH_R = 6371, ORBIT_R = 26571;           // km
export const polar = (r, deg) => ({ x: r * Math.cos(deg * Math.PI / 180), y: r * Math.sin(deg * Math.PI / 180) });
export function visibleSats(rec, sats) { return sats.filter(s => (s.x - rec.x) * rec.x + (s.y - rec.y) * rec.y > 0); }
export function orbitError(recDeg, satDegs, sigmaM = 3) {
  const rec = polar(EARTH_R, recDeg), vis = visibleSats(rec, satDegs.map(d => polar(ORBIT_R, d)));
  if (vis.length < 3) return { n: vis.length, dop: Infinity, err: Infinity };
  const d = dop(vis, rec, { clock: true }); return { n: vis.length, dop: d, err: d * sigmaM };
}
