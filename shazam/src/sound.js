// sound.js - WebAudio only. A held tone, soft blips, and a way to play a finished buffer of samples.
import { SR } from './lib.js';
let ctx = null, master = null, an = null, muted = false, held = null, playing = null;
try { muted = localStorage.getItem('shazam-muted') === '1'; } catch (e) {}
function ensure() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; an = ctx.createAnalyser(); an.fftSize = 1024; master.connect(an); an.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
export const sound = {
  get muted() { return muted; }, get state() { return ctx ? ctx.state : 'none'; }, start() { ensure(); },
  level() { if (!an) return 0; const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let t = 0; for (const v of d) t += v * v; return Math.sqrt(t / d.length); },
  toggle() { muted = !muted; try { localStorage.setItem('shazam-muted', muted ? '1' : '0'); } catch (e) {} if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.03); },
  // a tone that keeps going until release(); retune with set()
  hold(f, vol = 0.5) { const c = ensure(); if (!c) return null; this.release(true); const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.value = 0.0001; g.gain.setTargetAtTime(0.35 * vol, c.currentTime, 0.02); o.connect(g); g.connect(master); o.start(); held = { o, g }; return held; },
  set(f, vol) { if (!held) return; held.o.frequency.setTargetAtTime(f, ctx.currentTime, 0.02); held.g.gain.setTargetAtTime(0.35 * vol, ctx.currentTime, 0.02); },
  release(now) { if (!held) return; const h = held; held = null; h.g.gain.setTargetAtTime(0.0001, ctx.currentTime, now ? 0.005 : 0.06); h.o.stop(ctx.currentTime + 0.3); },
  get holding() { return !!held; },
  note(f, dur = 0.5, gain = 0.2) { const c = ensure(); if (!c || muted) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05); },
  blip(f = 880) { this.note(f, 0.12, 0.08); }, pop() { this.note(660, 0.12, 0.1); setTimeout(() => this.note(990, 0.18, 0.08), 60); }, win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.note(f, 0.6, 0.1), i * 90)); },
  play(x, onEnd) { const c = ensure(); if (!c) return null; this.stop(); const b = c.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(master); s.onended = () => { if (playing === s) { playing = null; onEnd && onEnd(); } }; s.start(); playing = s; return s; },
  stop() { if (playing) { const p = playing; playing = null; try { p.stop(); } catch (e) {} } }, get busy() { return !!playing; },
};
