// Renders every sound effect to public/sounds/*.wav from plain maths (no samples, no AI audio).
// Run: npm run sounds
import fs from 'node:fs';
const SR = 22050, OUT = new URL('../public/sounds/', import.meta.url);
fs.mkdirSync(OUT, { recursive: true });

const buf = sec => new Float32Array(Math.floor(sec * SR));
const wave = (type, ph) => type === 'square' ? (Math.sin(ph) >= 0 ? 0.6 : -0.6) : type === 'triangle' ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : Math.sin(ph);

// pitched tone with exponential pitch glide + exponential decay. wrap: tail wraps round (for loops)
function tone(b, { type = 'sine', f0, f1 = f0, start = 0, dur, vol = 0.3, vib = 0, wrap = false }) {
  let ph = 0; const n = Math.floor(dur * SR), s0 = Math.floor(start * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = f0 * Math.pow(f1 / f0, t / dur) + (vib ? Math.sin(2 * Math.PI * 6 * t) * vib : 0);
    ph += 2 * Math.PI * f / SR;
    const env = (t < 0.01 ? t / 0.01 : 1) * Math.pow(0.001, t / dur);
    let k = s0 + i; if (k >= b.length) { if (!wrap) break; k %= b.length; }
    b[k] += wave(type, ph) * env * vol;
  }
}
// band/low-pass filtered noise (state-variable filter) with a sweeping cutoff
function noise(b, { start = 0, dur, vol = 0.3, f0, f1 = f0, q = 1, low = false }) {
  let lo = 0, bd = 0; const n = Math.floor(dur * SR), s0 = Math.floor(start * SR);
  for (let i = 0; i < n && s0 + i < b.length; i++) {
    const t = i / SR, fc = f0 * Math.pow(f1 / f0, t / dur), f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 5) / SR);
    const x = Math.random() * 2 - 1; lo += f * bd; const hi = x - lo - bd / q; bd += f * hi;
    const env = (t < 0.01 ? t / 0.01 : 1) * Math.pow(0.001, t / dur);
    b[s0 + i] += (low ? lo : bd) * env * vol;
  }
}
function save(name, b, peak = 0.9) {
  let m = 0; for (const v of b) m = Math.max(m, Math.abs(v));
  const g = m > peak ? peak / m : 1, pcm = Buffer.alloc(44 + b.length * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + b.length * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(b.length * 2, 40);
  for (let i = 0; i < b.length; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[i] * g)) * 32767), 44 + i * 2);
  fs.writeFileSync(new URL(name + '.wav', OUT), pcm); console.log(name, (pcm.length / 1024).toFixed(0) + ' KB');
}

// ---- one-shots ----
let b = buf(0.12); tone(b, { f0: 900, f1: 250, dur: 0.09, vol: 0.5 }); save('pop', b);
b = buf(0.08); tone(b, { type: 'square', f0: 880, dur: 0.05, vol: 0.12 }); save('tick', b);
b = buf(0.4); tone(b, { f0: 140, f1: 45, dur: 0.28, vol: 0.7 }); noise(b, { dur: 0.12, vol: 0.9, f0: 500, f1: 150 }); tone(b, { type: 'square', f0: 90, f1: 60, start: 0.1, dur: 0.1, vol: 0.12 }); save('clunk', b);
b = buf(0.3); noise(b, { dur: 0.18, vol: 1.2, f0: 1800, f1: 400 }); tone(b, { f0: 500, f1: 150, dur: 0.12, vol: 0.22 }); save('splat', b);
b = buf(0.5); noise(b, { dur: 0.35, vol: 0.9, f0: 3000, f1: 300, q: 0.7, low: true }); tone(b, { f0: 700, f1: 200, dur: 0.15, vol: 0.3 }); save('poof', b);
b = buf(0.3); tone(b, { type: 'square', f0: 440, dur: 0.07, vol: 0.12 }); tone(b, { type: 'square', f0: 660, start: 0.09, dur: 0.07, vol: 0.12 }); save('beep', b);
b = buf(0.6); for (let i = 0; i < 5; i++) tone(b, { type: 'triangle', f0: 760 * (i % 2 ? 1.28 : 1), f1: 760 * (i % 2 ? 1.4 : 1.1), start: i * 0.075, dur: 0.06, vol: 0.28 }); save('giggle', b);
b = buf(1.7); tone(b, { f0: 720, f1: 300, dur: 1.5, vol: 0.3, vib: 14 }); save('sad', b);
b = buf(2.2); [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(b, { type: 'triangle', f0: f, dur: 0.35, start: i * 0.12, vol: 0.3 }); tone(b, { f0: f * 2, dur: 0.3, start: i * 0.12, vol: 0.08 }); }); save('win', b);

// ---- loops ----
// wind: noise whose pitch and loudness drift; whole numbers of cycles so it loops; cross-faded ends
{
  const LEN = 6, X = 0.25, total = Math.floor((LEN + X) * SR), raw = new Float32Array(total); let lo = 0, bd = 0;
  for (let i = 0; i < total; i++) {
    const t = i / SR, fc = 600 + 300 * Math.sin(2 * Math.PI * t / LEN), f = 2 * Math.sin(Math.PI * fc / SR), x = Math.random() * 2 - 1;
    lo += f * bd; const hi = x - lo - bd / 0.6; bd += f * hi; raw[i] = bd * (0.6 + 0.4 * Math.sin(2 * Math.PI * t / (LEN / 2)));
  }
  const n = Math.floor(LEN * SR), x = Math.floor(X * SR); b = raw.slice(0, n);
  for (let i = 0; i < x; i++) { const w = i / x; b[i] = raw[i] * w + raw[n + i] * (1 - w); }
  save('wind', b, 0.5);
}
// music: lazy pentatonic random walk, 32 steps, tails wrap round so it loops
{
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  b = buf(16); const scale = [0, 2, 4, 7, 9, 12, 14, 16]; let idx = 3;
  for (let s = 0; s < 32; s++) {
    idx = Math.max(0, Math.min(scale.length - 1, idx + [-2, -1, -1, 1, 1, 2][Math.floor(rnd() * 6)]));
    const f = 262 * Math.pow(2, scale[idx] / 12);
    if (rnd() < 0.8) { tone(b, { f0: f, start: s * 0.5, dur: 0.8, vol: 0.3, wrap: true }); tone(b, { type: 'triangle', f0: f * 2, start: s * 0.5, dur: 0.5, vol: 0.08, wrap: true }); }
    if (s % 4 === 0) tone(b, { f0: 131, start: s * 0.5, dur: 1.4, vol: 0.3, wrap: true });
  }
  save('music', b, 0.6);
}
