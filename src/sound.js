// ---------- sound: Howler.js playing the .wav files rendered by tools/make-sounds.mjs ----------
import { Howl, Howler } from 'howler';
import { rand } from './util.js';

const base = import.meta.env.BASE_URL + 'sounds/';
const sfx = {};
['pop', 'tick', 'clunk', 'splat', 'poof', 'beep', 'giggle', 'sad', 'win'].forEach(n => { sfx[n] = new Howl({ src: [base + n + '.wav'], volume: 0.8 }); });
const wind = new Howl({ src: [base + 'wind.wav'], loop: true, volume: 0.5 });
const music = new Howl({ src: [base + 'music.wav'], loop: true, volume: 0.35 });

let muted = false, started = false, ambientLevel = 1;
try { muted = localStorage.getItem('lpk-muted') === '1'; } catch (e) {}
Howler.mute(muted);

// repeated sounds go a little higher each time, then reset after a pause
const last = {};
function play(name, vol = 1, repeatPitch = true) {
  const now = performance.now() / 1000, r = last[name] || { n: 0, t: -9 };
  r.n = now - r.t > 1.2 ? 0 : (r.n + 1) % 6; r.t = now; last[name] = r;
  const id = sfx[name].play();
  sfx[name].rate(repeatPitch ? 1 + r.n * 0.06 + rand(-0.02, 0.02) : 1, id);
  sfx[name].volume(0.8 * vol, id);
}

export const Sound = {
  init() { // call from a tap: browsers only allow sound after one
    if (started) return; started = true; wind.play(); music.play();
    if (Howler.ctx && Howler.ctx.state === 'suspended') Howler.ctx.resume();
  },
  isMuted: () => muted,
  toggle() { muted = !muted; try { localStorage.setItem('lpk-muted', muted ? '1' : '0'); } catch (e) {} Howler.mute(muted); return muted; },
  // fade wind + music (used between scenes)
  ambientTo(v, secs) { ambientLevel = v; wind.fade(wind.volume(), 0.5 * v, secs * 1000); music.fade(music.volume(), 0.35 * v, secs * 1000); },
  duck(secs = 2) { this.ambientTo(0.15, 0.2); setTimeout(() => this.ambientTo(1, 1), secs * 1000); },

  pop() { play('pop', 0.9); }, tick() { play('tick', 0.6, false); }, clunk() { play('clunk', 1, false); }, splat() { play('splat'); },
  poof() { play('poof', 1, false); }, beep() { play('beep'); }, giggle() { play('giggle', 1, false); },
  sad() { this.duck(2); play('sad', 1, false); }, win() { play('win', 1, false); },
};
