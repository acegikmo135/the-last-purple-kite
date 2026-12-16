// sound.js - a quiet drone that follows the sun, plus a few soft sounds. All made with WebAudio, no files.
let ctx = null, master = null, an = null, pad = null, muted = false;
try { muted = localStorage.getItem('sky-muted') === '1'; } catch (e) {}
function ensure() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; an = ctx.createAnalyser(); an.fftSize = 1024; master.connect(an); an.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function tone(freq, { dur = 0.4, type = 'sine', gain = 0.1, at = 0, attack = 0.01, slide = 0 } = {}) { const c = ensure(); if (!c || muted) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05); }
export const sound = {
  get muted() { return muted; }, get ready() { return !!ctx; }, get state() { return ctx ? ctx.state : 'none'; }, level() { if (!an) return 0; const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let t = 0; for (const v of d) t += v * v; return Math.sqrt(t / d.length); }, start() { ensure(); this.startPad(); },
  toggle() { muted = !muted; try { localStorage.setItem('sky-muted', muted ? '1' : '0'); } catch (e) {} if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.05); },
  // a slow, warm drone: three soft sine waves a fifth apart, with a very slow shimmer. Lower when the sun is low.
  startPad() { const c = ensure(); if (!c || pad) return; const out = c.createGain(); out.gain.value = 0.0001; out.gain.setTargetAtTime(0.05, c.currentTime, 2); out.connect(master); const oscs = [1, 1.5, 2.002].map((r, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = 110 * r; g.gain.value = [0.5, 0.28, 0.16][i]; o.connect(g); g.connect(out); o.start(); return o; }); const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.12; lg.gain.value = 0.012; lfo.connect(lg); lg.connect(out.gain); lfo.start(); pad = { oscs, out }; },
  setSun(e) { if (!pad) return; const base = 92 + Math.max(-5, Math.min(90, e)) * 0.55; pad.oscs.forEach((o, i) => o.frequency.setTargetAtTime(base * [1, 1.5, 2.002][i], ctx.currentTime, 0.4)); },
  tink(wl) { const f = 330 * Math.pow(2, (700 - wl) / 300 * 1.6); tone(f, { dur: 0.22, type: 'triangle', gain: 0.045 }); },   // blue = high, red = low
  tick(f = 700) { tone(f, { dur: 0.05, type: 'triangle', gain: 0.04 }); },
  pop() { tone(520, { dur: 0.1, gain: 0.07 }); tone(780, { dur: 0.14, gain: 0.05, at: 0.05 }); },
  swish() { tone(300, { dur: 0.35, gain: 0.03, slide: 2.4, attack: 0.1 }); },
  win() { [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, { dur: 0.9, gain: 0.06, at: i * 0.1, attack: 0.03 })); },
};
