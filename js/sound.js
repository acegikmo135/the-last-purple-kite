'use strict';
// ---------- sound: everything is synthesized in code (no audio files, no AI audio) ----------
const Sound = (() => {
  let ctx = null, master, ambient, musicG, noiseBuf, muted = false;
  try { muted = localStorage.getItem('lpk-muted') === '1'; } catch (e) {}
  const last = {};

  // repeated sounds go a little higher each time, then reset after a pause
  function pitch(name) {
    const now = ctx ? ctx.currentTime : 0, r = last[name] || { n: 0, t: -9 };
    r.n = now - r.t > 1.2 ? 0 : (r.n + 1) % 6;
    r.t = now; last[name] = r;
    return 1 + r.n * 0.06 + rand(-0.02, 0.02);
  }
  function tone(type, f0, f1, dur, vol, delay = 0, dest) {
    if (!ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, f0, f1, q = 1, delay = 0, type = 'bandpass') {
    if (!ctx) return;
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  function startAmbient() {
    ambient = ctx.createGain(); ambient.connect(master);
    // wind loop = filtered noise whose pitch and loudness slowly wander
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), wg = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 0.6; wg.gain.value = 0.07;
    const l1 = ctx.createOscillator(), l1g = ctx.createGain(); l1.frequency.value = 0.18; l1g.gain.value = 300; l1.connect(l1g); l1g.connect(f.frequency);
    const l2 = ctx.createOscillator(), l2g = ctx.createGain(); l2.frequency.value = 0.11; l2g.gain.value = 0.035; l2.connect(l2g); l2g.connect(wg.gain);
    s.connect(f); f.connect(wg); wg.connect(ambient); s.start(); l1.start(); l2.start();
    // light music = a lazy random walk on a pentatonic scale
    musicG = ctx.createGain(); musicG.gain.value = 0.5; musicG.connect(ambient);
    const scale = [0, 2, 4, 7, 9, 12, 14, 16]; let idx = 3, step = 0;
    setInterval(() => {
      if (ctx.state !== 'running') return;
      step++; idx = clamp(idx + pick([-2, -1, -1, 1, 1, 2]), 0, scale.length - 1);
      const f0 = 262 * Math.pow(2, scale[idx] / 12);
      if (Math.random() < 0.8) { tone('sine', f0, f0, 0.7, 0.13, 0, musicG); tone('triangle', f0 * 2, f0 * 2, 0.4, 0.04, 0, musicG); }
      if (step % 4 === 0) tone('sine', 131, 131, 1.2, 0.14, 0, musicG);
    }, 480);
  }

  return {
    init() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        startAmbient();
      }
      if (ctx.state === 'suspended') ctx.resume();
    },
    isMuted: () => muted,
    toggle() {
      muted = !muted;
      try { localStorage.setItem('lpk-muted', muted ? '1' : '0'); } catch (e) {}
      if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
      return muted;
    },
    ambientTo(v, secs) { if (!ctx) return; const t = ctx.currentTime; ambient.gain.cancelScheduledValues(t); ambient.gain.setValueAtTime(ambient.gain.value, t); ambient.gain.linearRampToValueAtTime(v, t + secs); },
    duck(secs = 2) { this.ambientTo(0.15, 0.2); setTimeout(() => this.ambientTo(1, 1), secs * 1000); },

    pop()   { const p = pitch('pop'); tone('sine', 900 * p, 250 * p, 0.09, 0.45); },
    tick()  { tone('square', 880, 880, 0.05, 0.1); },
    clunk() { tone('sine', 140, 45, 0.28, 0.7); noise(0.12, 0.35, 500, 150, 1); tone('square', 90, 60, 0.1, 0.12, 0.1); },
    splat() { const p = pitch('splat'); noise(0.18, 0.45, 1800 * p, 400, 1); tone('sine', 500 * p, 150, 0.12, 0.22); },
    poof()  { noise(0.35, 0.4, 3000, 300, 0.7, 0, 'lowpass'); tone('sine', 700, 200, 0.15, 0.3); },
    beep()  { const p = pitch('beep'); tone('square', 440 * p, 440 * p, 0.07, 0.12); tone('square', 660 * p, 660 * p, 0.07, 0.12, 0.09); },
    giggle() {
      const b = rand(650, 900);
      for (let i = 0; i < 5; i++) tone('triangle', b * (i % 2 ? 1.28 : 1), b * (i % 2 ? 1.4 : 1.1), 0.06, 0.28, i * 0.075);
    },
    sad() {
      if (!ctx) return; this.duck(2);
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(720, t); o.frequency.exponentialRampToValueAtTime(300, t + 1.4);
      v.frequency.value = 6; vg.gain.value = 14; v.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      o.connect(g); g.connect(master); o.start(t); v.start(t); o.stop(t + 1.6); v.stop(t + 1.6);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => { tone('triangle', f, f, 0.35, 0.3, i * 0.12); tone('sine', f * 2, f * 2, 0.3, 0.08, i * 0.12); });
    },
  };
})();
