// Renders every sound to flock/sounds/*.wav from plain maths (no samples, no AI audio).
// Run: node tools/make-sounds.mjs
import fs from 'node:fs';
const SR = 22050, OUT = new URL('../sounds/', import.meta.url);
fs.mkdirSync(OUT, { recursive: true });
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const buf = s => new Float32Array(Math.floor(s * SR));
const TAU = Math.PI * 2;

// a pitched tone: exponential glide f0->f1, attack, exponential decay. wrap = tail wraps (for loops)
function tone(b, { f0, f1 = f0, start = 0, dur, vol = 0.3, attack = 0.01, wrap = false, type = 'sine' }) {
  let ph = 0; const n = Math.floor(dur * SR), s0 = Math.floor(start * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = f0 * Math.pow(f1 / f0, t / dur); ph += TAU * f / SR;
    const env = (t < attack ? t / attack : 1) * Math.pow(0.001, t / dur);
    let k = s0 + i; if (k >= b.length) { if (!wrap) break; k %= b.length; }
    b[k] += (type === 'tri' ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : Math.sin(ph)) * env * vol;
  }
}
// bell = a tone with an inharmonic overtone
const bell = (b, o) => { tone(b, o); tone(b, { ...o, f0: o.f0 * 2.76, f1: undefined, vol: (o.vol || 0.3) * 0.25, dur: o.dur * 0.5 }); };
function noise(b, { start = 0, dur, vol = 0.3, f0, f1 = f0, q = 1, low = false, attack = 0.01 }) {
  let lo = 0, bd = 0; const n = Math.floor(dur * SR), s0 = Math.floor(start * SR);
  for (let i = 0; i < n && s0 + i < b.length; i++) {
    const t = i / SR, fc = f0 * Math.pow(f1 / f0, t / dur), f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 5) / SR), x = rnd() * 2 - 1;
    lo += f * bd; const hi = x - lo - bd / q; bd += f * hi;
    b[s0 + i] += (low ? lo : bd) * (t < attack ? t / attack : 1) * Math.pow(0.001, t / dur) * vol;
  }
}
function save(name, b, peak = 0.9) {
  let m = 0; for (const v of b) m = Math.max(m, Math.abs(v));
  const g = m > peak ? peak / m : 1, pcm = Buffer.alloc(44 + b.length * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + b.length * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(b.length * 2, 40);
  for (let i = 0; i < b.length; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[i] * g)) * 32767), 44 + i * 2);
  fs.writeFileSync(new URL(name + '.wav', OUT), pcm); console.log(name.padEnd(10), (pcm.length / 1024).toFixed(0) + ' KB');
}
const N = n => 261.63 * Math.pow(2, n / 12); // note n semitones above middle C

// ---- one-shots ----
let b = buf(0.2); tone(b, { f0: 500, f1: 1300, dur: 0.12, vol: 0.5 }); tone(b, { f0: 1500, f1: 2100, start: 0.06, dur: 0.06, vol: 0.12 }); save('pop', b);
b = buf(0.06); tone(b, { f0: 1100, dur: 0.045, vol: 0.3 }); save('click', b);
b = buf(0.7); noise(b, { dur: 0.2, f0: 300, f1: 2400, vol: 1.2, q: 0.8, attack: 0.05 }); noise(b, { start: 0.18, dur: 0.4, f0: 2400, f1: 400, vol: 1.0, q: 0.8, attack: 0.01 }); save('whoosh', b);
b = buf(1.3); [4, 7, 11].forEach((n, i) => bell(b, { f0: N(n + 12), start: i * 0.11, dur: 0.9, vol: 0.28 })); save('chime', b);
b = buf(3); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => bell(b, { f0: N(n + 12), start: i * 0.1, dur: 1.4, vol: 0.26 }));
noise(b, { start: 0.1, dur: 1.6, f0: 6000, f1: 3000, vol: 0.18, q: 2, attack: 0.3 }); save('flourish', b);
b = buf(0.7); noise(b, { dur: 0.5, f0: 2800, f1: 300, vol: 1.1, low: true }); tone(b, { f0: 220, f1: 70, dur: 0.25, vol: 0.5 }); save('splash', b);
b = buf(0.4); tone(b, { f0: 2400, dur: 0.18, vol: 0.2 }); tone(b, { f0: 3100, start: 0.07, dur: 0.2, vol: 0.18 }); save('sparkle', b);
b = buf(1.2); bell(b, { f0: N(19), dur: 0.8, vol: 0.3 }); bell(b, { f0: N(24), start: 0.14, dur: 0.9, vol: 0.3 }); save('ding', b);
b = buf(3.2); [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => bell(b, { f0: N(n + 12), start: i * 0.14, dur: 1.2, vol: 0.26 })); save('win', b);

// ---- loops ----
// underwater ambience: soft low rumble that swells, plus a few quiet bubbles (whole cycles so it loops)
{
  const LEN = 8, X = 0.3, total = Math.floor((LEN + X) * SR), raw = new Float32Array(total); let lo = 0, bd = 0;
  for (let i = 0; i < total; i++) {
    const t = i / SR, fc = 260 + 170 * Math.sin(TAU * t / LEN), f = 2 * Math.sin(Math.PI * fc / SR), x = rnd() * 2 - 1;
    lo += f * bd; const hi = x - lo - bd / 0.7; bd += f * hi; raw[i] = bd * (0.7 + 0.3 * Math.sin(TAU * t / (LEN / 2)));
  }
  [0.7, 2.6, 3.4, 5.9, 7.1].forEach(t0 => tone(raw, { f0: 380 + rnd() * 300, f1: 900 + rnd() * 500, start: t0, dur: 0.09, vol: 0.05 }));
  const n = Math.floor(LEN * SR), x = Math.floor(X * SR); b = raw.slice(0, n);
  for (let i = 0; i < x; i++) { const w = i / x; b[i] = raw[i] * w + raw[n + i] * (1 - w); }
  save('ambient', b, 0.6);
}
// calm music: slow pads (C, Am, F, G) + sparse bell melody. 32 s, tails wrap so it loops.
{
  b = buf(32); const chords = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]], scale = [0, 2, 4, 7, 9, 12, 14];
  chords.forEach((ch, c) => ch.forEach(n => tone(b, { f0: N(n), start: c * 8, dur: 8.5, vol: 0.07, attack: 1.8, wrap: true, type: 'tri' })));
  let idx = 3;
  for (let s = 0; s < 64; s++) {
    idx = Math.max(0, Math.min(scale.length - 1, idx + [-2, -1, -1, 1, 1, 2][Math.floor(rnd() * 6)]));
    if (rnd() < 0.55) bell(b, { f0: N(scale[idx] + 12), start: s * 0.5, dur: 1.6, vol: 0.12, wrap: true });
  }
  save('music', b, 0.6);
}
