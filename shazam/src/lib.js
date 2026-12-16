// lib.js - everything Shazam-like, in plain JS. No audio files: the tunes are made from numbers.
export const SR = 8000, WIN = 512, HOP = 256, BIN_HZ = SR / WIN, FRAME_S = HOP / SR;      // 15.6 Hz per bin, 32 ms per column
export const NBINS = 128;                                                                  // we keep 0 - 2000 Hz
export const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = f => { const m = Math.round(69 + 12 * Math.log2(f / 440)); return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); };

// ---- a seeded random number generator (so the tests and the page agree) -------------------------------------------------------
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.2832 * r());

// ---- the Fourier transform: "which pitches are in this sound?" ---------------------------------------------------------------------
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -6.283185307179586 / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const u = i + k, v = i + k + len / 2, xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr; re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
const HANN = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(6.283185307179586 * i / WIN));
const _re = new Float64Array(WIN), _im = new Float64Array(WIN);
// one column of the picture: loudness of each pitch (0..NBINS) for the WIN samples starting at 'start'
export function column(x, start, out = new Float32Array(NBINS)) {
  for (let i = 0; i < WIN; i++) { _re[i] = (x[start + i] || 0) * HANN[i]; _im[i] = 0; } fft(_re, _im);
  for (let k = 0; k < NBINS; k++) out[k] = Math.hypot(_re[k], _im[k]) / (WIN / 4); return out;
}
export function spectrogram(x) { const n = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1), cols = []; for (let t = 0; t < n; t++) cols.push(column(x, t * HOP)); return cols; }

// ---- the tunes (all made up here, nothing copyrighted) -------------------------------------------------------------------------------
// each tune: a name, and notes [midi note, beats]. Tempo in beats per second. A bass note is added under every bar.
const T = (name, bps, notes, bass) => ({ name, bps, notes, bass });
export const TUNES = [
  T('Morning Walk', 2.1, [[67, 1], [69, 1], [71, 1], [74, 2], [72, 1], [71, 1], [69, 2], [67, 1], [69, 1], [71, 1], [67, 1], [64, 2], [62, 1], [64, 1], [67, 2], [69, 1], [71, 1], [74, 1], [76, 2], [74, 1], [72, 1], [71, 3]], [43, 50, 48, 43]),
  T('Rainy Window', 1.6, [[60, 2], [63, 1], [67, 1], [65, 2], [63, 1], [60, 1], [58, 2], [60, 1], [63, 1], [67, 2], [70, 2], [68, 1], [67, 1], [65, 1], [63, 1], [60, 3]], [48, 44, 46, 41]),
  T('Bike Ride', 2.8, ((a) => [...a, ...a.map(([m, b]) => [m + 5, b]), [72, 2]])([[72, .5], [72, .5], [76, 1], [74, .5], [72, .5], [69, 1], [71, .5], [71, .5], [74, 1], [72, .5], [71, .5], [67, 1], [69, .5], [72, .5], [76, .5], [79, .5], [77, 1], [74, 1]]), [48, 45, 47, 43]),
  T('Lantern', 1.5, [[65, 1.5], [68, .5], [72, 1], [70, 1], [68, 2], [65, 1], [63, 1], [61, 2], [63, 1], [65, 1], [68, 1.5], [70, .5], [72, 2], [75, 2], [73, 1], [72, 1], [70, 2]], [41, 49, 46, 44]),
  T('Market Day', 2.4, ((a) => [...a, ...a.map(([m, b]) => [m + 3, b])])([[62, 1], [66, 1], [69, 1], [66, 1], [62, 1], [66, 1], [69, 2], [67, 1], [71, 1], [74, 1], [71, 1], [67, 1], [71, 1], [74, 2], [73, 1], [69, 1], [66, 1], [62, 2]]), [50, 55, 52, 50]),
  T('Night Train', 1.9, [[69, 1], [69, 1], [72, 2], [76, 1], [74, 1], [72, 2], [69, 1], [67, 1], [64, 2], [67, 1], [69, 1], [72, 1], [76, 1], [79, 2], [76, 2], [74, 1], [72, 1], [69, 2]], [45, 48, 43, 40]),
];
// the decoy: the very same notes as tune 0, in a different rhythm
export const DECOY = (() => { const t = TUNES[0], r = rng(5), ms = t.notes.map(([m]) => m); for (let i = ms.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ms[i], ms[j]] = [ms[j], ms[i]]; } return { name: 'Decoy (same notes, shuffled)', bps: t.bps * 1.15, notes: ms.map(m => [m, [0.5, 1, 1.5, 2][Math.floor(r() * 4)]]), bass: t.bass }; })();

function partial(x, i0, n, f, amp, ph = 0) { const w = 6.283185307179586 * f / SR; for (let i = 0; i < n; i++) { const e = Math.min(1, i / 120) * Math.min(1, (n - i) / 400) * (0.6 + 0.4 * Math.exp(-i / (SR * 0.5))); x[i0 + i] += amp * e * Math.sin(w * i + ph); } }
export function renderTune(t) {
  const total = t.notes.reduce((a, [, b]) => a + b, 0) / t.bps, x = new Float32Array(Math.ceil((total + 0.3) * SR));
  let at = 0; for (const [m, b] of t.notes) { const i0 = Math.round(at * SR), n = Math.round(b / t.bps * SR * 0.96), f = midi(m); partial(x, i0, n, f, 0.5); partial(x, i0, n, f * 2, 0.18); partial(x, i0, n, f * 3, 0.07); at += b / t.bps; }
  const bar = 4 / t.bps; let k = 0; for (let s = 0; s < total; s += bar, k++) { const i0 = Math.round(s * SR), n = Math.min(Math.round(bar * SR * 0.95), x.length - i0 - 1); partial(x, i0, n, midi(t.bass[k % t.bass.length]), 0.3); partial(x, i0, n, midi(t.bass[k % t.bass.length]) * 2, 0.1); }
  let mx = 0; for (const v of x) mx = Math.max(mx, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= mx * 1.05; return x;
}
// a "hum": just the tune notes as plain wobbly tones, slightly off key
export function renderHum(t, seed = 3) { const r = rng(seed), total = t.notes.reduce((a, [, b]) => a + b, 0) / t.bps, x = new Float32Array(Math.ceil((total + 0.3) * SR)); let at = 0; for (const [m, b] of t.notes) { const i0 = Math.round(at * SR), n = Math.round(b / t.bps * SR * 0.9), f = midi(m - 12 + (r() - 0.5) * 1.2) * 1.0; partial(x, i0, n, f, 0.6, r() * 6); at += b / t.bps * (0.93 + r() * 0.14); } return x; }

// ---- noise -------------------------------------------------------------------------------------------------------------------------
export function noiseOf(n, seed = 11, cafe = false) {
  const r = rng(seed), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = gauss(r);
  if (cafe) { // chatter: bursts of low "voice" tones that glide around, plus clinks
    for (let v = 0; v < 5; v++) { let f = 140 + r() * 160, ph = r() * 6, amp = 0.9; for (let i = 0; i < n; i++) { if (i % 1600 === 0) { f = 120 + r() * 380; amp = r() < 0.35 ? 0.1 : 0.9; } ph += 6.283 * f * (1 + 0.04 * Math.sin(i / 700 + v)) / SR; x[i] += amp * 0.9 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)); } }
  }
  let e = 0; for (const v of x) e += v * v; const s = 1 / Math.sqrt(e / n); for (let i = 0; i < n; i++) x[i] *= s; return x;        // loudness 1 (rms)
}
// mix noise into a clip. level 0..1: 0 = clean, 1 = the noise is much louder than the music
export function addNoise(clip, level, cafe = false, seed = 11) {
  let e = 0; for (const v of clip) e += v * v; const rms = Math.sqrt(e / clip.length), n = noiseOf(clip.length, seed, cafe), gain = rms * level * level * (cafe ? 3 : 6), out = new Float32Array(clip.length);
  for (let i = 0; i < clip.length; i++) out[i] = clip[i] + n[i] * gain; return out;
}

// ---- stars: the loudest dots in the picture --------------------------------------------------------------------------------------------
// keep a dot only if it is the loudest in its neighbourhood, then keep only the best 'perSec' of every second
export function peaks(cols, perSec = 30) {
  const nt = cols.length, found = [], R = 4, TR = 0;
  let gmax = 0; for (const c of cols) for (let k = 1; k < NBINS; k++) gmax = Math.max(gmax, c[k]);
  for (let t = 0; t < nt; t++) for (let k = 2; k < NBINS - 1; k++) { const v = cols[t][k]; if (v < gmax * 0.06) continue; let ok = true;
    for (let dt = -TR; dt <= TR && ok; dt++) { const c = cols[t + dt]; if (!c) continue; for (let dk = -R; dk <= R; dk++) { if (!dt && !dk) continue; const u = c[k + dk]; if (u === undefined) continue; if (u > v || (u === v && (dt < 0 || (dt === 0 && dk < 0)))) { ok = false; break; } } }
    if (ok) found.push({ t, k, v }); }
  const per = Math.round(1 / FRAME_S), out = [];
  for (let s = 0; s * per < nt; s++) out.push(...found.filter(p => p.t >= s * per && p.t < (s + 1) * per).sort((a, b) => b.v - a.v).slice(0, perSec));
  return out.sort((a, b) => a.t - b.t || a.k - b.k);
}

// ---- fingerprints: pairs of stars ----------------------------------------------------------------------------------------------------------
export const FAN = 5, DT_MIN = 2, DT_MAX = 48, DK_MAX = 40;
export const hashOf = (k1, k2, dt) => (k1 << 16) | (k2 << 8) | dt;
export function pairsOf(pk) {
  const out = []; for (let i = 0; i < pk.length; i++) { let n = 0; for (let j = i + 1; j < pk.length && n < FAN; j++) { const dt = pk[j].t - pk[i].t; if (dt < DT_MIN) continue; if (dt > DT_MAX) break; if (Math.abs(pk[j].k - pk[i].k) > DK_MAX) continue; out.push({ a: pk[i], b: pk[j], h: hashOf(pk[i].k, pk[j].k, dt), t: pk[i].t }); n++; } } return out;
}
export function buildIndex(tunes, perSec = 30) {
  const map = new Map(), info = [];
  tunes.forEach((tn, id) => { const x = renderTune(tn), pk = peaks(spectrogram(x), perSec), pr = pairsOf(pk); info.push({ id, name: tn.name, x, pk, pairs: pr.length }); for (const p of pr) { let l = map.get(p.h); if (!l) map.set(p.h, l = []); l.push(id, p.t); } });
  return { map, info };
}
// who is this clip? every matching pair votes for (song, how far into the song the clip starts). One big pile = a match.
export function match(index, clipPairs, minVotes = 20) {
  const votes = new Map(); let total = clipPairs.length;
  for (const p of clipPairs) { const l = index.map.get(p.h); if (!l) continue; for (let i = 0; i < l.length; i += 2) { const key = l[i] * 100000 + (l[i + 1] - p.t + 50000); votes.set(key, (votes.get(key) || 0) + 1); } }
  const per = new Map(); let best = null, second = 0;
  for (const [key, n] of votes) { const id = Math.floor(key / 100000), off = key % 100000 - 50000; per.set(id, Math.max(per.get(id) || 0, n)); if (!best || n > best.n) best = { id, off, n }; }
  for (const [id, n] of per) if (best && id !== best.id) second = Math.max(second, n);
  const hist = best ? [...votes].filter(([k]) => Math.floor(k / 100000) === best.id).map(([k, n]) => [k % 100000 - 50000, n]) : [];
  return { id: best && best.n >= minVotes && best.n >= second * 2 ? best.id : -1, best, second, total, votes: best ? best.n : 0, hist };
}
export function identify(index, clip, perSec = 30) { return match(index, pairsOf(peaks(spectrogram(clip), perSec))); }
export const clipOf = (x, startSec, secs) => x.slice(Math.round(startSec * SR), Math.round((startSec + secs) * SR));
