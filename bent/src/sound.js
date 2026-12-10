// ---------------------------------------------------------------------------
// sound.js - tiny synthesised sounds (Web Audio). No files to download.
// While the computer learns, the pitch climbs with the match score: you can HEAR it getting better.
// ---------------------------------------------------------------------------
let ctx = null, muted = false, lastT = 0;
try { muted = localStorage.getItem('bent-muted') === '1'; } catch (e) { /* private mode */ }

export const sound = {
  get muted() { return muted; },
  start() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) ctx = new A(); } if (ctx && ctx.state === 'suspended') ctx.resume(); },
  toggle() { muted = !muted; try { localStorage.setItem('bent-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ } return muted; },
  blip(freq, dur = 0.14, type = 'sine', vol = 0.12, delay = 0) {
    if (!ctx || muted) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  },
  add(k) { this.blip(440 * Math.pow(1.122, k), 0.16, 'triangle', 0.14); },            // each new bend is a higher note
  tap() { this.blip(260, 0.07, 'triangle', 0.09); },
  off() { this.blip(180, 0.1, 'triangle', 0.1); },
  drag(v) { const now = performance.now(); if (now - lastT < 70) return; lastT = now; this.blip(300 + 260 * v, 0.05, 'sine', 0.03); },   // v: 0..1 = how good the match is
  learn(match) { const now = performance.now(); if (now - lastT < 90) return; lastT = now; this.blip(220 + match * 6.5, 0.07, 'sine', 0.035); },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.blip(f, 0.4, 'triangle', 0.12, i * 0.09)); },
};
