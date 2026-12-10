// ---------------------------------------------------------------------------
// audio.js - Howler.js wrapper. Browsers only allow sound after a tap, so
// nothing starts until audio.start() is called from the first tap.
// Every sound also has a visual twin somewhere else, so mute loses nothing.
// ---------------------------------------------------------------------------
const { Howl, Howler } = window;

const SFX = ['pop', 'click', 'whoosh', 'chime', 'flourish', 'splash', 'sparkle', 'ding', 'win'];
const VOL = { pop: 0.7, click: 0.5, whoosh: 0.6, chime: 0.8, flourish: 0.9, splash: 0.7, sparkle: 0.6, ding: 0.8, win: 0.9 };

export function createAudio() {
  const sfx = {};
  SFX.forEach(n => { sfx[n] = new Howl({ src: ['sounds/' + n + '.wav'], volume: VOL[n], preload: true }); });
  const ambient = new Howl({ src: ['sounds/ambient.wav'], loop: true, volume: 0 });
  const music = new Howl({ src: ['sounds/music.wav'], loop: true, volume: 0 });
  const LEVEL = { ambient: 0.55, music: 0.4 };
  let level = 1, started = false, muted = false, last = {};
  try { muted = localStorage.getItem('flock-muted') === '1'; } catch (e) {}
  Howler.mute(muted);

  const api = {
    get muted() { return muted; },
    start() { // call from a tap
      if (started) return; started = true;
      if (Howler.ctx && Howler.ctx.state === 'suspended') Howler.ctx.resume();
      ambient.play(); music.play(); api.fadeTo(1, 1.2);
    },
    // fade the ambience + music (used between scenes, and to duck under big sounds)
    fadeTo(v, secs = 0.5) {
      level = v;
      ambient.fade(ambient.volume(), LEVEL.ambient * v, secs * 1000);
      music.fade(music.volume(), LEVEL.music * v, secs * 1000);
    },
    duck(secs = 2) { api.fadeTo(0.35, 0.2); setTimeout(() => api.fadeTo(1, 1.2), secs * 1000); },
    // play a sound with a little random pitch change (repeats rise a bit, then reset)
    play(name, { vol = 1, pitch = 1, vary = true, minGap = 0 } = {}) {
      const s = sfx[name]; if (!s || !started) return;
      const now = performance.now(), r = last[name] || { n: 0, t: -9999 };
      if (now - r.t < minGap) return;
      r.n = now - r.t > 1200 ? 0 : (r.n + 1) % 6; r.t = now; last[name] = r;
      const id = s.play();
      s.rate(pitch * (vary ? 1 + r.n * 0.05 + (Math.random() - 0.5) * 0.04 : 1), id);
      s.volume(VOL[name] * vol, id);
    },
    toggleMute() {
      muted = !muted; Howler.mute(muted);
      try { localStorage.setItem('flock-muted', muted ? '1' : '0'); } catch (e) {}
      return muted;
    },
    // pause everything when the tab is hidden (saves battery)
    suspend(hidden) { if (!started) return; if (hidden) { ambient.pause(); music.pause(); } else { ambient.play(); music.play(); } },
  };
  document.addEventListener('visibilitychange', () => api.suspend(document.hidden));
  return api;
}
