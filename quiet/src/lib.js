// lib.js - the maths of "Making silence". No page code, so it can be tested in node.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const deg = r => (r * 180) / Math.PI, rad = d => (d * Math.PI) / 180;

// two sine waves of the same pitch added together: how loud is the result compared with the best case (in step)?
export function sumLoudness(ampA, ampB, phaseDeg) { const rms = Math.sqrt((ampA * ampA + ampB * ampB + 2 * ampA * ampB * Math.cos(rad(phaseDeg))) / 2); return rms / Math.sqrt((ampA + ampB) ** 2 / 2); }
export const beatRate = (f1, f2) => Math.abs(f1 - f2);

// anti-noise = the noise, flipped upside down, and played `delay` seconds late.
// gain 1 means a perfect copy. Returns how big what is LEFT is, compared with the original (1 = no change, 0 = silence, >1 = worse).
export function residual(freq, delay, gain = 1) { const w = TAU * freq; return Math.sqrt(Math.max(0, 1 + gain * gain - 2 * gain * Math.cos(w * delay))); }
export const dB = r => 20 * Math.log10(Math.max(r, 1e-6));

// ---- real noise, simulated --------------------------------------------------------------------------------------------------
// Real headphones only try to cancel low sounds. Above ~1 kHz the copy is too late, so they back off.
export const ancGain = f => f <= 700 ? 1 : f >= 1500 ? 0 : 1 - (f - 700) / 800;
export const cushion = f => 1 / Math.sqrt(1 + (f / 1000) ** 2);          // ear cushions block high sounds, pass low ones
export const SOURCES = {
  engine: { name: 'Engine rumble', freqs: [60, 90, 120, 180, 240], note: 'low and steady' },
  chatter: { name: 'People talking', freqs: [300, 500, 800, 1200, 2000, 3000], note: 'middle, always changing' },
  fan: { name: 'Fan hiss', freqs: [3000, 4500, 6000, 8000], note: 'high and hissy' },
};
export function sourceLeft(key, { anc, cushions, delay = 0.0001 }) {
  const fs = SOURCES[key].freqs; let sum = 0;
  for (const f of fs) { let r = 1; if (anc) r *= residual(f, delay, ancGain(f)); if (cushions) r *= cushion(f); sum += r * r; }
  return Math.sqrt(sum / fs.length);
}
export function totalLeft(on, opts) { const keys = Object.keys(SOURCES).filter(k => on[k]); if (!keys.length) return 0; return Math.sqrt(keys.reduce((s, k) => s + sourceLeft(k, opts) ** 2, 0) / keys.length); }

// ---- the final puzzle: two hidden tones; you set the size and timing of an anti-tone for each ----------------------------
export function puzzleLeft(noise, anti) {
  let left = 0, base = 0;
  noise.forEach((n, i) => { const a = anti[i], re = n.amp * Math.cos(rad(n.phase)) + a.amp * Math.cos(rad(a.phase)), im = n.amp * Math.sin(rad(n.phase)) + a.amp * Math.sin(rad(a.phase)); left += re * re + im * im; base += n.amp * n.amp; });
  return Math.sqrt(left / base);
}
export const wrap = d => ((d % 360) + 360) % 360;
