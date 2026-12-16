// audio.js - everything you hear is made here, in code: sine tones with a chosen timing (phase), and three kinds of noise.
let ctx = null, master = null, meter = null, muted = false;
try { muted = localStorage.getItem('quiet-muted') === '1'; } catch (e) {}
const tones = new Map(), waves = new Map(), noises = {};
function ensure() {
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.6; meter = ctx.createAnalyser(); meter.fftSize = 1024; master.connect(meter); meter.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume(); return ctx;
}
// sin(wt + phase) as a PeriodicWave. phase in whole degrees (cached).
function wave(phaseDeg) { const k = Math.round(((phaseDeg % 360) + 360) % 360); if (!waves.has(k)) { const p = (k * Math.PI) / 180; waves.set(k, ctx.createPeriodicWave(new Float32Array([0, Math.sin(p)]), new Float32Array([0, Math.cos(p)]), { disableNormalization: true })); } return waves.get(k); }

function noiseBuffer(sec = 2) { const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let s = 12345; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; } return b; }
function makeNoise(kind) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(master); const src = [];
  if (kind === 'engine') { // a low growl: a few low saw waves, squeezed through a low filter, with a slow wobble
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; const g = ctx.createGain(); g.gain.value = 0.5; lp.connect(g); g.connect(out);
    [47, 62, 94].forEach((f, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = 0.35 / (i + 1); o.connect(og); og.connect(lp); o.start(); src.push(o); });
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 0.18; lfo.connect(lg); lg.connect(g.gain); lfo.start(); src.push(lfo);
  } else if (kind === 'fan') { // a hiss: noise with the low half removed
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(); n.loop = true; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500; n.connect(hp); hp.connect(out); n.start(); src.push(n);
  } else { // chatter: noise shaped by two moving "mouth" filters and chopped into syllables
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(); n.loop = true; const amp = ctx.createGain(); amp.gain.value = 0.6; n.connect(amp);
    [[500, 3.1], [1500, 4.3]].forEach(([c, r]) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4; bp.frequency.value = c; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = r; lg.gain.value = c * 0.35; lfo.connect(lg); lg.connect(bp.frequency); lfo.start(); amp.connect(bp); bp.connect(out); src.push(lfo); });
    const syl = ctx.createOscillator(), sg = ctx.createGain(); syl.frequency.value = 3.7; sg.gain.value = 0.45; syl.connect(sg); sg.connect(amp.gain); syl.start(); n.start(); src.push(n, syl);
  }
  return { out, src };
}

export const audio = {
  get muted() { return muted; }, get ready() { return !!ctx; }, get ctx() { return ctx; },
  start() { return ensure(); },
  toggle() { muted = !muted; try { localStorage.setItem('quiet-muted', muted ? '1' : '0'); } catch (e) {} if (master) master.gain.setTargetAtTime(muted ? 0 : 0.6, ctx.currentTime, 0.02); },
  // hold a steady tone. id names it so it can be changed later. freq in Hz, amp 0..1, phase in degrees.
  tone(id, freq, amp, phase = 0) {
    if (!ensure()) return; let t = tones.get(id);
    if (!t) { const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0; o.setPeriodicWave(wave(phase)); o.frequency.value = freq; o.connect(g); g.connect(master); o.start(); t = { o, g, phase: -1 }; tones.set(id, t); }
    t.o.frequency.setTargetAtTime(freq, ctx.currentTime, 0.01); t.g.gain.setTargetAtTime(amp * 0.22, ctx.currentTime, 0.02); if (Math.round(phase) !== t.phase) { t.o.setPeriodicWave(wave(phase)); t.phase = Math.round(phase); }
  },
  stopTones() { if (!ctx) return; for (const [id, t] of tones) { t.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); const o = t.o; setTimeout(() => { try { o.stop(); } catch (e) {} }, 300); } tones.clear(); },
  noise(kind, level) { if (!ensure()) return; if (!noises[kind]) noises[kind] = makeNoise(kind); noises[kind].out.gain.setTargetAtTime(level, ctx.currentTime, 0.04); },
  stopNoise() { if (!ctx) return; for (const k of Object.keys(noises)) noises[k].out.gain.setTargetAtTime(0, ctx.currentTime, 0.03); },
  stopAll() { this.stopTones(); this.stopNoise(); },
  level() { if (!meter) return 0; const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); },
  // little interface sounds (not part of the lesson)
  blip(f = 660, dur = 0.12, gain = 0.07, at = 0) { if (!ensure() || muted) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05); },
  tap() { this.blip(520, 0.08, 0.06); }, pop() { this.blip(740, 0.1, 0.07); this.blip(1110, 0.12, 0.04, 0.05); },
  win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.blip(f, 0.4, 0.07, i * 0.08)); },
};
