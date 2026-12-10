// ---------------------------------------------------------------------------
// sound.js - synthesised sound (Web Audio). No audio files to download.
//
// Nothing here is a plain beep. The sounds are small physical models:
//   * a PLUCKED STRING (Karplus-Strong)  - every time you add a neuron
//   * a MALLET on wood (marimba-like)     - steps, learning, the finish
//   * a soft wooden TICK and THUD         - taps and switching a bend off
//   * a gentle BOWED tone                 - follows your finger while you drag; higher = closer match
// Everything goes through a short, quiet room reverb and a gentle limiter, and
// every pitch comes from one pentatonic scale, so any mix of sounds stays pleasant.
// ---------------------------------------------------------------------------
let ctx = null, out = null, master = null, noise = null, muted = false, lastDrag = 0, lastLearn = 0, learnN = 0, voice = null, voiceTimer = 0;
const plucks = new Map();
try { muted = localStorage.getItem('bent-muted') === '1'; } catch (e) { /* private mode */ }

const SCALE = [0, 2, 4, 7, 9];                                            // major pentatonic
const note = (deg, base = 261.63) => { const o = Math.floor(deg / 5), i = ((Math.round(deg) % 5) + 5) % 5; return base * Math.pow(2, (SCALE[i] + 12 * o) / 12); };
const clamp01 = v => Math.max(0, Math.min(1, v));

function build() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
  ctx = new A(); const sr = ctx.sampleRate;
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -16; lim.knee.value = 12; lim.ratio.value = 4; lim.attack.value = 0.004; lim.release.value = 0.2;
  master.connect(lim); lim.connect(ctx.destination);
  out = ctx.createGain(); out.connect(master);                              // dry
  const send = ctx.createGain(); send.gain.value = 0.2; out.connect(send);   // a little room around everything
  const conv = ctx.createConvolver(), len = Math.floor(sr * 1.3), ir = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.35; d[i] = lp * Math.pow(1 - i / len, 3.2); } }
  conv.buffer = ir; send.connect(conv); conv.connect(master);
  noise = ctx.createBuffer(1, sr, sr); const nd = noise.getChannelData(0); for (let i = 0; i < sr; i++) nd[i] = Math.random() * 2 - 1;
  return true;
}
const ready = () => ctx && !muted;
const at = (delay = 0) => ctx.currentTime + delay;

// a plucked string: a short burst of noise circulating in a loop that loses a little energy each pass
function pluckBuffer(freq) {
  const key = Math.round(freq * 10); if (plucks.has(key)) return plucks.get(key);
  const sr = ctx.sampleRate, n = Math.floor(sr * 1.8), N = Math.max(4, Math.round(sr / freq - 0.5)), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0), line = new Float32Array(N);
  let seed = key * 7919 + 13, e = 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  for (let i = 0; i < N; i++) { e = e * 0.55 + rnd() * 0.45; line[i] = e; }                    // a softened burst: a finger, not a pick
  const loss = Math.pow(10, -3 / (freq * 1.5)), tune = (sr / (N + 0.5)) / freq;                // ~1.5 s to fade; the averaging adds half a sample of delay
  let idx = 0, peak = 0;
  for (let i = 0; i < n; i++) { const a = line[idx], b = line[(idx + 1) % N]; d[i] = a; line[idx] = (a + b) * 0.5 * loss; idx = (idx + 1) % N; if (Math.abs(a) > peak) peak = Math.abs(a); }
  const fade = Math.floor(sr * 0.08); for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
  for (let i = 0; i < n; i++) d[i] *= 0.85 / (peak || 1);
  const r = { buf, tune }; plucks.set(key, r); return r;
}

export const sound = {
  get muted() { return muted; },
  start() { if (!ctx) build(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
  toggle() { muted = !muted; try { localStorage.setItem('bent-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ } if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03); return muted; },

  // ---- the instruments
  pluck(freq, vol = 0.5, delay = 0) {
    if (!ready()) return; const { buf, tune } = pluckBuffer(freq), t = at(delay);
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = tune;
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 230; body.gain.value = 5; body.Q.value = 1.1;     // the wooden box under the string
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    const g = ctx.createGain(); g.gain.value = vol; s.connect(body); body.connect(lp); lp.connect(g); g.connect(out); s.start(t);
  },
  mallet(freq, vol = 0.12, delay = 0, ring = 0.9) {
    if (!ready()) return; const t = at(delay);
    [[1, 1, 1], [3.93, 0.32, 0.32], [9.3, 0.07, 0.1]].forEach(([r, a, dk]) => {                  // a wooden bar rings at 1 : ~4 : ~9 times its pitch
      if (freq * r > 9000) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = freq * r;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.06, ring * dk));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + ring + 0.05);
    });
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; bp.type = 'bandpass'; bp.frequency.value = Math.min(4200, freq * 4); bp.Q.value = 1.2;   // the "tock" of the mallet itself
    g.gain.setValueAtTime(vol * 0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.022); s.connect(bp); bp.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, 0.05);
  },
  tick(vol = 0.1, pitch = 1) {                                                                   // a soft wooden tick
    if (!ready()) return; const t = at(), s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; bp.type = 'bandpass'; bp.frequency.value = 1700 * pitch; bp.Q.value = 3.5; g.gain.setValueAtTime(vol * 3.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    s.connect(bp); bp.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, 0.06);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(330 * pitch, t); o.frequency.exponentialRampToValueAtTime(190 * pitch, t + 0.045);
    og.gain.setValueAtTime(vol * 0.9, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.1);
  },
  thud() {                                                                                       // a muted, low knock: something switches off
    if (!ready()) return; const t = at(), o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.16); lp.type = 'lowpass'; lp.frequency.value = 600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.26);
    this.tick(0.1, 0.6);
  },
  whoosh() {                                                                                     // a page turning
    if (!ready()) return; const t = at(), s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.32);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38); s.connect(bp); bp.connect(g); g.connect(out); s.start(t); s.stop(t + 0.42);
  },

  // ---- what the game uses
  tap() { this.tick(0.24); },
  off() { this.thud(); },
  add(k) { this.pluck(note(2 + (k % 8)), 0.55); this.tick(0.08, 1.3); },                          // every new neuron is a higher string
  step(n) { this.mallet(note([3, 5, 7, 9][Math.max(0, Math.min(3, n))]), 0.16, 0, 1.1); },        // multiply, add, cut, done: four steps up
  slide(v) {                                                                                     // a slider moving: soft ticks that climb
    const now = performance.now(); if (now - lastDrag < 55) return; lastDrag = now; this.mallet(note(Math.round(clamp01(v) * 9) + 1), 0.05, 0, 0.35);
  },
  drag(v) {                                                                                      // v: 0..1, how good the match is. A soft held tone follows your finger.
    if (!ready()) return; const f = note(Math.round(clamp01(v) * 9), 196), t = ctx.currentTime;
    if (!voice) {
      const g = ctx.createGain(), lp = ctx.createBiquadFilter(), a = ctx.createOscillator(), b = ctx.createOscillator(), c = ctx.createOscillator();
      g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.6; a.type = 'triangle'; b.type = 'sawtooth'; b.detune.value = 6; c.type = 'sine';
      const bg = ctx.createGain(); bg.gain.value = 0.18; const cg = ctx.createGain(); cg.gain.value = 0.5; a.connect(lp); b.connect(bg); bg.connect(lp); c.connect(cg); cg.connect(lp); lp.connect(g); g.connect(out); a.start(); b.start(); c.start(); voice = { g, a, b, c, lp };
    }
    for (const o of [voice.a, voice.b]) o.frequency.setTargetAtTime(f, t, 0.05); voice.c.frequency.setTargetAtTime(f / 2, t, 0.05);
    voice.lp.frequency.setTargetAtTime(700 + 1500 * clamp01(v), t, 0.08); voice.g.gain.setTargetAtTime(0.055, t, 0.04);
    clearTimeout(voiceTimer); voiceTimer = setTimeout(() => { if (voice && ctx) voice.g.gain.setTargetAtTime(0, ctx.currentTime, 0.09); }, 130);
  },
  learn(match) {                                                                                 // while learning: a slow shower of soft mallet notes that rises as the match improves
    const now = performance.now(); if (now - lastLearn < 170) return; lastLearn = now; learnN++;
    const top = Math.round(clamp01(match / 100) * 9); this.mallet(note(Math.max(0, top - [0, 2, 1, 3][learnN % 4]) + 1), 0.045, 0, 0.7);
  },
  win() {                                                                                        // a small arpeggio and a warm chord underneath
    if (!ready()) return; [5, 7, 9, 10, 12].forEach((d, i) => this.mallet(note(d), 0.13, i * 0.085, 1.4));
    const t = at(0.05); [note(5, 130.8), note(7, 130.8), note(10, 130.8)].forEach(f => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2); o.connect(g); g.connect(out); o.start(t); o.stop(t + 2.3); });
  },
};
