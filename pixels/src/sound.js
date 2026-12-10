// ---------------------------------------------------------------------------
// sound.js - calm interface sounds (Web Audio). No audio files, no music.
//
// Only a few very short, soft, dry sounds, like the clicks of a good app:
//   click  - a faint tap                         (buttons, picking something up)
//   pop    - a small round "bloop"                (adding a neuron, finishing a step)
//   thup   - a low soft knock                     (switching a neuron off, removing)
//   swish  - a quiet breath of air                (moving on to the next scene)
//   done   - one gentle rising swell              (a scene finished)
// Nothing plays while you drag or while the computer learns: silence is calm.
// ---------------------------------------------------------------------------
let ctx = null, out = null, master = null, noise = null, muted = false, lastSlide = 0;
try { muted = localStorage.getItem('pixels-muted') === '1'; } catch (e) { /* private mode */ }

function build() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
  ctx = new A(); const sr = ctx.sampleRate;
  master = ctx.createGain(); master.gain.value = muted ? 0 : 3;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 10; lim.ratio.value = 4; lim.attack.value = 0.003; lim.release.value = 0.15;
  master.connect(lim); lim.connect(ctx.destination); out = master;
  noise = ctx.createBuffer(1, sr, sr); const d = noise.getChannelData(0); for (let i = 0; i < sr; i++) d[i] = Math.random() * 2 - 1;
  return true;
}
const ready = () => ctx && !muted;

// a short burst of filtered noise
function burst(t, { dur = 0.02, lo = 400, hi = 3000, vol = 0.1 }) {
  const s = ctx.createBufferSource(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; a.type = 'highpass'; a.frequency.value = lo; b.type = 'lowpass'; b.frequency.value = hi;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(a); a.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 0.4, dur + 0.02);
}
// a soft sine that glides from one pitch to another and fades quickly
function tone(t, f0, f1, dur, vol, cutoff = 1600) {
  const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7); lp.type = 'lowpass'; lp.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03);
}

export const sound = {
  get muted() { return muted; },
  start() { if (!ctx) build(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
  toggle() { muted = !muted; try { localStorage.setItem('pixels-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ } if (master) master.gain.setTargetAtTime(muted ? 0 : 3, ctx.currentTime, 0.03); return muted; },

  click() { if (!ready()) return; const t = ctx.currentTime; burst(t, { dur: 0.014, lo: 700, hi: 3200, vol: 0.09 }); tone(t, 150, 105, 0.035, 0.07, 500); },
  pop(f = 340, vol = 0.1) { if (!ready()) return; const t = ctx.currentTime; tone(t, f, f * 1.55, 0.11, vol); },
  thup() { if (!ready()) return; const t = ctx.currentTime; tone(t, 170, 90, 0.12, 0.16, 420); burst(t, { dur: 0.012, lo: 300, hi: 1200, vol: 0.04 }); },
  swish() {
    if (!ready()) return; const t = ctx.currentTime, s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(1500, t + 0.22);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); s.connect(bp); bp.connect(g); g.connect(out); s.start(t); s.stop(t + 0.3);
  },
  done() { if (!ready()) return; const t = ctx.currentTime; tone(t, 380, 640, 0.34, 0.1, 1400); },

  // ---- what the game calls
  tap() { this.click(); },
  off() { this.thup(); },
  add(k = 0) { this.pop(300 + (k % 6) * 12); },             // a tiny difference each time, so it never feels like one sample on repeat
  step() { this.pop(380, 0.09); },
  slide() { if (!ready()) return; const now = performance.now(); if (now - lastSlide < 90) return; lastSlide = now; burst(ctx.currentTime, { dur: 0.01, lo: 900, hi: 2600, vol: 0.1 }); },
  whoosh() { this.swish(); },
  win() { this.done(); },
  drag() { /* silent on purpose */ },
  learn() { /* silent on purpose */ },
};
