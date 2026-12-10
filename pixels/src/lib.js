// ---------------------------------------------------------------------------
// lib.js - the maths and the pictures. No DOM, so it can be tested in Node.
// ---------------------------------------------------------------------------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- bits ------------------------------------------------------------------
export const toBits = (n, width = 8) => Array.from({ length: width }, (_, i) => (n >> (width - 1 - i)) & 1);       // 37 -> [0,0,1,0,0,1,0,1]
export const fromBits = bits => bits.reduce((a, b) => a * 2 + b, 0);
export const bitString = (n, width = 8) => toBits(n, width).join('');
export const hex2 = n => n.toString(16).toUpperCase().padStart(2, '0');
export const fmtBytes = n => n < 1000 ? Math.round(n) + ' bytes' : n < 1e6 ? (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + ' KB' : n < 1e9 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB' : (n / 1e9).toFixed(1) + ' GB';
export const commas = n => Math.round(n).toLocaleString('en-US');

// ---- colour ----------------------------------------------------------------
export const colourGap = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));   // 0 = identical
export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
// keep only 2^bits shades of one colour channel (bits 1..8)
export function quantize(v, bits) { const top = (1 << bits) - 1; return Math.round((clamp(v, 0, 255) / 255) * top) * 255 / top; }

// ---- the picture: a sunset, drawn by a formula, so it can be sampled at ANY size and stay exact -----------------------
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// u, v in 0..1 (v = 0 is the top). returns [r, g, b] 0..255
export function sunset(u, v) {
  let c = mix([38, 52, 112], [255, 176, 112], clamp(v / 0.7, 0, 1) ** 1.3);                                           // sky
  const sx = u - 0.68, sy = v - 0.52, d = Math.sqrt(sx * sx + sy * sy);
  if (d < 0.11) c = [255, 233, 150]; else if (d < 0.2) c = mix(c, [255, 214, 140], (0.2 - d) / 0.09 * 0.55);          // sun and its glow
  if (v < 0.4 && hash(Math.floor(u * 90), Math.floor(v * 90)) > 0.985) c = [250, 245, 230];                           // a few stars
  const hill1 = 0.66 + 0.045 * Math.sin(u * 5.2 + 0.6), hill2 = 0.8 + 0.04 * Math.sin(u * 3.1 + 1.7);
  if (v > hill1) c = [74, 78, 124];                                                                                    // far hill
  if (u > 0.16 && u < 0.36 && v > 0.62 && v < 0.8) {                                                                   // house
    c = [238, 196, 150]; if (u > 0.22 && u < 0.27 && v > 0.67 && v < 0.73) c = [255, 224, 120];
  }
  if (u > 0.14 && u < 0.38 && v > 0.52 && v < 0.62 && (v - 0.52) / 0.1 > Math.abs(u - 0.26) / 0.12) c = [196, 70, 58];  // roof
  if (v > hill2) {                                                                                                     // near hill with grass and a fence
    c = [28, 44, 70]; const g = hash(Math.floor(u * 140), Math.floor(v * 140)); c = [c[0] + g * 26, c[1] + g * 34, c[2] + g * 20];
    if (v > hill2 + 0.01 && v < hill2 + 0.1 && Math.abs(((u * 24) % 1) - 0.5) < 0.12) c = [190, 160, 120];
  }
  return c;
}
// the picture sampled on an n x n grid (at the middle of every cell). Uint8ClampedArray of RGBA
export function sampleSunset(n, bits = 8) {
  const out = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = sunset((x + 0.5) / n, (y + 0.5) / n), o = (y * n + x) * 4;
    out[o] = quantize(c[0], bits); out[o + 1] = quantize(c[1], bits); out[o + 2] = quantize(c[2], bits); out[o + 3] = 255;
  }
  return out;
}
export const rawSize = (n, bits = 8) => (n * n * 3 * bits) / 8;                  // bytes for an n x n colour picture

// ---- 8 x 8 black-and-white pictures ----------------------------------------
export const HEART = ['01100110', '11111111', '11111111', '11111111', '01111110', '00111100', '00011000', '00000000'].map(r => r.split('').map(Number));
export const gridMatch = (a, b) => { let k = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (a[y][x] === b[y][x]) k++; return k; };

// ---- compression: a small, honest JPEG (8 x 8 blocks, cosine transform, rounding) -------------------------------------
const C = Array.from({ length: 8 }, (_, k) => Array.from({ length: 8 }, (_, n) => Math.cos(((2 * n + 1) * k * Math.PI) / 16) * (k === 0 ? Math.SQRT1_2 : 1) / 2));
export function dct8(b) { const t = new Float64Array(64), o = new Float64Array(64); for (let y = 0; y < 8; y++) for (let k = 0; k < 8; k++) { let s = 0; for (let x = 0; x < 8; x++) s += b[y * 8 + x] * C[k][x]; t[y * 8 + k] = s; } for (let k = 0; k < 8; k++) for (let l = 0; l < 8; l++) { let s = 0; for (let y = 0; y < 8; y++) s += t[y * 8 + l] * C[k][y]; o[k * 8 + l] = s; } return o; }
export function idct8(f) { const t = new Float64Array(64), o = new Float64Array(64); for (let k = 0; k < 8; k++) for (let x = 0; x < 8; x++) { let s = 0; for (let l = 0; l < 8; l++) s += f[k * 8 + l] * C[l][x]; t[k * 8 + x] = s; } for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { let s = 0; for (let k = 0; k < 8; k++) s += t[k * 8 + x] * C[k][y]; o[y * 8 + x] = s; } return o; }
const QTAB = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
// gray: Float array n*n (0..255). thrown: 0 (keep everything) .. 100 (throw away almost all detail).
export function jpegLike(gray, n, thrown) {
  const q = clamp(100 - thrown, 1, 100), scale = q < 50 ? 5000 / q : 200 - 2 * q, out = new Float64Array(n * n); let kept = 0, total = 0;
  for (let by = 0; by < n; by += 8) for (let bx = 0; bx < n; bx += 8) {
    const blk = new Float64Array(64); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) blk[y * 8 + x] = gray[(by + y) * n + bx + x] - 128;
    const f = dct8(blk); for (let i = 0; i < 64; i++) { const qi = Math.max(1, Math.floor((QTAB[i] * scale + 50) / 100)), r = Math.round(f[i] / qi); if (r !== 0) kept++; f[i] = r * qi; total++; }
    const b2 = idct8(f); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out[(by + y) * n + bx + x] = clamp(b2[y * 8 + x] + 128, 0, 255);
  }
  return { out, kept, total, saved: 1 - kept / total };
}
export function sunsetGray(n) { const g = new Float64Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = sunset((x + 0.5) / n, (y + 0.5) / n); g[y * n + x] = luma(c[0], c[1], c[2]); } return g; }

// ---- video: a ball bouncing in front of the sunset sky -----------------------------------------------------------------
export const FRAMES = 16;
export function videoFrame(f, n = 32) {
  const out = new Uint8ClampedArray(n * n * 4), t = (f % FRAMES) / FRAMES, bx = 0.12 + 0.76 * t, by = 0.78 - 0.5 * Math.abs(Math.sin(t * Math.PI * 2)) , r = 0.085;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n, v = (y + 0.5) / n; let c = mix([30, 40, 96], [255, 190, 130], clamp(v, 0, 1) ** 1.2);
    if (v > 0.86) c = [32, 46, 70];                                                                                    // ground
    const d = Math.hypot(u - bx, v - by); if (d < r) c = [228, 87, 46];                                               // the ball
    const o = (y * n + x) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
  }
  return out;
}
export function changedPixels(a, b) { let k = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) k++; return k; }
