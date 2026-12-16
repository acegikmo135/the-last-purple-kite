// sound.js - a few quiet sounds made with WebAudio. No audio files. Muted state is remembered.
let ctx = null, master = null, muted = false;
try { muted = localStorage.getItem('gps-muted') === '1'; } catch (e) {}
function ensure() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function tone(freq, { dur = 0.25, type = 'sine', gain = 0.2, at = 0, slide = 0, attack = 0.006 } = {}) {
  const c = ensure(); if (!c || muted) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
export const sound = {
  get muted() { return muted; }, start() { ensure(); },
  toggle() { muted = !muted; try { localStorage.setItem('gps-muted', muted ? '1' : '0'); } catch (e) {} if (master) master.gain.value = muted ? 0 : 0.5; },
  ping(f = 640) { tone(f, { dur: 1.3, gain: 0.16, slide: 0.985 }); tone(f * 2, { dur: 0.7, gain: 0.04 }); },     // a soft sonar ping
  echo(f = 640) { tone(f * 1.5, { dur: 0.5, gain: 0.07, slide: 0.99 }); },
  tick(f = 900) { tone(f, { dur: 0.05, type: 'triangle', gain: 0.07 }); },
  snap() { tone(520, { dur: 0.09, gain: 0.1 }); tone(780, { dur: 0.12, gain: 0.07, at: 0.04 }); },
  win() { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, { dur: 0.5, gain: 0.1, at: i * 0.09 })); },
  step() { tone(392, { dur: 0.18, gain: 0.08 }); tone(587, { dur: 0.3, gain: 0.07, at: 0.07 }); },
};
