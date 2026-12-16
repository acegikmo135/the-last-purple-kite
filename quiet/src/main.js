// main.js - six short steps, one per tab. Every sound is made in audio.js; every number comes from lib.js.
import { TAU, clamp, sumLoudness, beatRate, residual, dB, SOURCES, sourceLeft, totalLeft, puzzleLeft, wrap } from './lib.js';
import { audio } from './audio.js';

const $ = id => document.getElementById(id), cv = $('cv'), g = cv.getContext('2d');
const COL = { ink: '#1d1b2f', coral: '#ff5a5f', sky: '#3d8bff', mint: '#1fc8a8', sun: '#ffc233', plum: '#8b5cf6', grey: '#a9a5bd' };
let W = 0, H = 0, now = 0;
const S = { i: -1, done: [], max: 0, playing: false, tip: false };
const st = {};

// ---- drawing ------------------------------------------------------------------------------------------------------------------
function layout() { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); }
function grid(mid = true) { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#efe8d2'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= W; x += 40) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 0; y <= H; y += 40) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); if (mid) { g.strokeStyle = '#d8d0b6'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke(); } }
function trace(fn, color, lw = 3, amp = 0.38, dash = null) { g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; if (dash) g.setLineDash(dash); g.beginPath(); const n = Math.max(120, Math.floor(W / 2)); for (let k = 0; k <= n; k++) { const x = (k / n) * W, y = H / 2 - fn(k / n) * amp * H; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.restore(); }
function label(t, x, y, col = COL.ink, size = 13, align = 'left') { g.fillStyle = col; g.font = `750 ${size}px "Bricolage Grotesque", system-ui, sans-serif`; g.textAlign = align; g.fillText(t, x, y); }
const rng = (id, label, min, max, step, val, color) => `<label class="rng"><span class="lab">${label} <b id="${id}v"></b></span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${label}"${color ? ` style="--c:${color}"` : ''}></label>`;
const paint = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
const playBtn = '<button class="pill play" id="play" aria-pressed="false">Hear it</button>';
const fmt = (v, d = 1) => v.toFixed(d);
function setPlay(on) { S.playing = on; const b = $('play'); if (b) { b.setAttribute('aria-pressed', on); b.textContent = on ? 'Stop' : 'Hear it'; } if (!on) audio.stopAll(); else steps[S.i].sound && steps[S.i].sound(); }
function wirePlay() { const b = $('play'); if (b) b.onclick = () => { audio.start(); audio.tap(); setPlay(!S.playing); }; }
const chips = list => { if (S.tip) return; const h = list.map(([t, on]) => `<span class="chip${on ? ' on' : ''}">${on ? '✓ ' : ''}${t}</span>`).join(''); if ($('tipline').dataset.h !== h) { $('tipline').dataset.h = h; $('tipline').innerHTML = h; } };

// ---- the six steps ---------------------------------------------------------------------------------------------------------
const steps = [
  { // 1. see (and hear) a sound
    tab: 'See', head: 'Sound is a wave', sub: 'When you hear a note, the air is pushing and pulling. Press Hear it, then slide the pitch and the volume.',
    ctl: () => playBtn + rng('pitch', 'Pitch', 0, 100, 1, 30, COL.sky) + rng('vol', 'Volume', 0, 100, 1, 55, COL.coral),
    enter() { Object.assign(st, { moved: { pitch: false, vol: false } }); const f = () => 110 * 2 ** ((+$('pitch').value / 100) * 3); st.f = f;
      for (const id of ['pitch', 'vol']) $(id).oninput = () => { st.moved[id] = true; paint($(id)); this.upd(); this.sound(); }; this.upd(); },
    upd() { $('pitchv').textContent = Math.round(st.f()) + ' Hz'; $('volv').textContent = $('vol').value + '%'; paint($('pitch')); paint($('vol')); },
    sound() { if (S.playing) audio.tone('a', st.f(), +$('vol').value / 100); },
    draw() { grid(); const f = st.f(), a = +$('vol').value / 100, T = 0.02; trace(x => a * Math.sin(TAU * (f * x * T + now * 0.0004)), COL.sky, 4); label('one fifth of a hundredth of a second', 10, H - 10, '#8a85a4', 12); },
    chips: () => [['Moved the pitch', st.moved.pitch], ['Moved the volume', st.moved.vol]],
    say: () => `Pitch ${Math.round(st.f())} Hz = <b>${Math.round(st.f())}</b> wiggles every second. Higher pitch, tighter wiggles. Louder, taller.`,
    tip: () => !S.playing ? 'Press Hear it first. Headphones make this better.' : 'Slide the Pitch. Then slide the Volume.',
    isDone: () => st.moved.pitch && st.moved.vol,
  },

  { // 2. two waves added together
    tab: 'Add', head: 'Waves add up', sub: 'Two speakers play the same note. Slide the pink wave sideways. Find the loudest spot, and the silent one.',
    ctl: () => playBtn + rng('ph', 'Slide pink wave', 0, 360, 1, 60, COL.coral) + '<div class="meter"><span class="lab">Loudness</span><div class="bar"><i id="lb"></i></div></div>',
    enter() { Object.assign(st, { loud: false, quiet: false }); $('ph').oninput = () => { paint($('ph')); this.upd(); this.sound(); }; this.upd(); },
    upd() { const L = sumLoudness(1, 1, +$('ph').value); $('phv').textContent = $('ph').value + '°'; $('lb').style.width = Math.round(L * 100) + '%'; $('lb').style.background = L < 0.1 ? COL.mint : L > 0.95 ? COL.coral : COL.sky; if (L > 0.97) st.loud = true; if (L < 0.06) st.quiet = true; paint($('ph')); },
    sound() { if (S.playing) { audio.tone('a', 220, 0.7, 0); audio.tone('b', 220, 0.7, +$('ph').value); } },
    draw() { grid(); const ph = rad($('ph').value), T = 0.0115, o = now * 0.0004, A = x => Math.sin(TAU * (220 * x * T + o)), B = x => Math.sin(TAU * (220 * x * T + o) + ph);
      trace(A, COL.sky, 3, 0.2, [1, 0]); trace(B, COL.coral, 3, 0.2); trace(x => (A(x) + B(x)) / 2, COL.ink, 5, 0.38); label('blue', 10, 22, COL.sky); label('pink', 52, 22, COL.coral); label('both together', 98, 22, COL.ink); },
    chips: () => [['Loudest', st.loud], ['Silence', st.quiet]],
    say: () => { const L = sumLoudness(1, 1, +$('ph').value); return L > 0.97 ? 'Peaks meet peaks: <b>twice as strong</b>. Louder!' : L < 0.06 ? 'Peaks meet <b>dips</b>. They cancel. Silence!' : `The two waves partly fight each other. Loudness <b>${Math.round(L * 100)}%</b>.`; },
    tip: () => !st.loud ? 'Slide until the black wave is as tall as it gets.' : !st.quiet ? 'Now slide until the black wave goes flat.' : 'Flat line = silence. Remember that.',
    isDone: () => st.loud && st.quiet,
  },

  { // 3. beats
    tab: 'Beats', head: 'Almost the same note', sub: 'Two notes that are almost equal make a wobble: wah, wah, wah. One note is a mystery string. Tune yours until the wobble stops.',
    ctl: () => playBtn + rng('fb', 'Your string', 4300, 4500, 1, 4300, COL.coral) + '<div class="meter"><span class="lab">Wobbles / sec</span><div class="bar"><i id="lb"></i></div></div>',
    enter() { const opts = [432.6, 435.2, 437.9, 442.3, 444.8, 447.4]; Object.assign(st, { fm: opts[Math.floor(Math.random() * opts.length)], hold: 0, tuned: false }); $('fb').oninput = () => { this.upd(); this.sound(); }; this.upd(); },
    fb: () => +$('fb').value / 10,
    upd() { $('fbv').textContent = fmt(+$('fb').value / 10) + ' Hz'; paint($('fb')); },
    sound() { if (S.playing) { audio.tone('a', st.fm, 0.7); audio.tone('b', +$('fb').value / 10, 0.7); } },
    frame(dt) { const d = beatRate(st.fm, +$('fb').value / 10); $('lb').style.width = clamp(d / 10, 0, 1) * 100 + '%'; $('lb').style.background = d < 0.25 ? COL.mint : COL.sky; if (!st.tuned) { st.hold = d < 0.3 ? st.hold + dt : 0; if (st.hold > 1) { st.tuned = true; } } },
    draw() { grid(); const d = beatRate(st.fm, +$('fb').value / 10), env = t => Math.abs(Math.cos(Math.PI * d * t)); const win = 2;
      trace(x => env(x * win), COL.coral, 3, 0.38); trace(x => -env(x * win), COL.coral, 3, 0.38); trace(x => env(x * win) * Math.sin(TAU * 34 * x * win), COL.ink, 1.5, 0.38);
      const px = ((now * 0.0005) % 1) * W; g.strokeStyle = 'rgba(29,27,47,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke(); label('two seconds', 10, H - 10, '#8a85a4', 12); },
    chips: () => [['In tune', st.tuned]],
    say: () => { const d = beatRate(st.fm, +$('fb').value / 10); return st.tuned ? 'No wobble: <b>in tune</b>. Guitar players do exactly this.' : d < 0.3 ? 'Almost... hold still.' : `The wobble is <b>${fmt(d)}</b> a second. That is exactly how far apart the notes are.`; },
    tip: () => 'Wobbling fast means far apart. Slide so it slows down, then stops.',
    isDone: () => st.tuned,
  },

  { // 4. the flip (with a prediction first)
    tab: 'Flip', head: 'Flip it upside down', sub: 'Headphones listen to the noise, then play a flipped copy. Press Hear it, turn on Flip, and slide the pitch from low to high.',
    ctl: () => playBtn + '<button class="pill opt" id="flip" aria-pressed="false">Flip it: off</button>' + rng('pt', 'Noise pitch', 0, 100, 1, 0, COL.sky) + rng('dl', 'Delay', 0, 100, 1, 30, COL.plum),
    enter() { Object.assign(st, { guess: null, low: false, high: false }); $('ctl').classList.add('off'); const a = $('ask'); a.hidden = false; a.innerHTML = '<p>Guess first. The headphone is a little slow to react. Which sounds will it have trouble with?</p><div class="opts"><button class="pill" data-g="low">Low sounds</button><button class="pill" data-g="high">High sounds</button></div>';
      a.onclick = e => { const b = e.target.closest('button'); if (!b) return; st.guess = b.dataset.g; a.hidden = true; $('ctl').classList.remove('off'); audio.pop(); };
      $('flip').onclick = () => { st.flip = !st.flip; $('flip').setAttribute('aria-pressed', st.flip); $('flip').textContent = 'Flip it: ' + (st.flip ? 'on' : 'off'); audio.tap(); this.sound(); };
      for (const id of ['pt', 'dl']) $(id).oninput = () => { this.upd(); this.sound(); }; st.flip = false; this.upd(); },
    f: () => 100 * 2 ** ((+$('pt').value / 100) * 4.3), tau: () => +$('dl').value * 1e-5,                      // 0 to 1.0 ms
    upd() { $('ptv').textContent = Math.round(this.f()) + ' Hz'; $('dlv').textContent = fmt(this.tau() * 1000, 2) + ' ms'; paint($('pt')); paint($('dl')); const r = this.left(); if (st.flip && this.tau() >= 0.0002) { if (this.f() <= 200 && r < 0.5) st.low = true; if (this.f() >= 1200 && r > 1.2) st.high = true; } },
    left() { return st.flip ? residual(this.f(), this.tau()) : 1; },
    sound() { if (!S.playing) return; const f = this.f(); audio.tone('n', f, 0.7, 0); if (st.flip) audio.tone('a', f, 0.7, 180 - 360 * f * this.tau()); else audio.tone('a', f, 0, 0); },
    draw() { grid(); const f = this.f(), tau = this.tau(), T = 6 / f, o = now * 0.0004, N = x => Math.sin(TAU * (f * x * T + o)), A = x => -Math.sin(TAU * (f * (x * T - tau) + o));
      trace(N, COL.grey, 3, 0.2); if (st.flip) { trace(A, COL.coral, 3, 0.2); trace(x => (N(x) + A(x)) / 2, COL.ink, 5, 0.38); } else trace(N, COL.ink, 5, 0.38);
      label('noise', 10, 22, '#8a85a4'); if (st.flip) { label('flipped copy', 62, 22, COL.coral); label('what you hear', 160, 22, COL.ink); } },
    chips: () => [['Tried low', st.low], ['Tried high', st.high]],
    say() { if (!st.flip) return 'The noise on its own. Turn on Flip.'; const r = this.left(), d = dB(r); return r < 0.5 ? `Quieter by <b>${Math.round(-d)} dB</b>. The flipped copy cancels the noise.` : r < 1 ? `Only a little quieter (<b>${Math.round(-d)} dB</b>). The copy is late.` : `<b>Louder</b> by ${Math.round(d)} dB! The copy is so late it adds instead of cancels.`; },
    tip: () => !st.flip ? 'Press Hear it, then Flip it.' : !st.low ? 'Try a low pitch first. It cancels well.' : !st.high ? 'Now slide the pitch up past 1,200 Hz.' : 'High sounds change too fast for a slow copy to keep up.',
    isDone: () => st.low && st.high,
    after: () => st.guess === 'high' ? 'You guessed right: high is the hard part.' : 'High sounds are the hard part.',
  },

  { // 5. real noise
    tab: 'Noise', head: 'Real noise is messy', sub: 'Turn on all three noises. Then add noise cancelling and the ear cushions. Watch what each one can and cannot do.',
    ctl: () => '<div class="src">' + playBtn.replace('class="pill play"', 'class="pill play small"') + '<button class="pill opt small" data-k="engine" aria-pressed="false">Engine</button><button class="pill opt small" data-k="chatter" aria-pressed="false">Talking</button><button class="pill opt small" data-k="fan" aria-pressed="false">Fan</button></div><div class="src"><button class="pill opt small" id="anc" aria-pressed="false">Noise cancelling</button><button class="pill opt small" id="cush" aria-pressed="false">Ear cushions</button></div>',
    enter() { Object.assign(st, { on: { engine: false, chatter: false, fan: false }, anc: false, cush: false });
      document.querySelectorAll('.src [data-k]').forEach(b => b.onclick = () => { st.on[b.dataset.k] = !st.on[b.dataset.k]; b.setAttribute('aria-pressed', st.on[b.dataset.k]); audio.tap(); this.sound(); });
      $('anc').onclick = () => { st.anc = !st.anc; $('anc').setAttribute('aria-pressed', st.anc); audio.tap(); this.sound(); }; $('cush').onclick = () => { st.cush = !st.cush; $('cush').setAttribute('aria-pressed', st.cush); audio.tap(); this.sound(); }; },
    opts: () => ({ anc: st.anc, cushions: st.cush }),
    total() { return totalLeft(st.on, this.opts()); },
    sound() { if (!S.playing) return; const base = { engine: 0.5, chatter: 0.34, fan: 0.09 }; for (const k of Object.keys(SOURCES)) audio.noise(k, st.on[k] ? base[k] * sourceLeft(k, this.opts()) : 0); },
    draw() { grid(false); const keys = Object.keys(SOURCES), rows = keys.length + 1, rh = H / (rows + 0.2), lw = Math.min(150, W * 0.3), bx = lw + 14, bw = W - bx - 16;
      keys.concat(['total']).forEach((k, i) => { const y = rh * (i + 0.6), total = k === 'total', on = total ? Object.values(st.on).some(Boolean) : st.on[k], left = total ? this.total() : sourceLeft(k, this.opts()), name = total ? 'What you hear' : SOURCES[k].name;
        label(name, 12, y + 5, on ? COL.ink : '#aaa6bd', 14); g.fillStyle = '#efe8d2'; g.fillRect(bx, y - 11, bw, 22); if (on) { g.fillStyle = total ? COL.ink : [COL.coral, COL.plum, COL.sky][i]; g.fillRect(bx, y - 11, bw * left, 22); label(Math.round(left * 100) + '%', Math.min(bx + bw * left + 6, bx + bw - 36), y + 5, left > 0.82 ? '#fff' : COL.ink, 13); }
        g.strokeStyle = COL.ink; g.lineWidth = 2; g.strokeRect(bx, y - 11, bw, 22); });
    },
    chips: () => [['All three noises', Object.values(st.on).every(Boolean)], ['Under a third', Object.values(st.on).every(Boolean) && st.anc && st.cush && steps[4].total() < 0.35]],
    say() { const any = Object.values(st.on).some(Boolean); if (!any) return 'Turn on a noise to hear it. This is a <b>simulation</b>: real headphones do it inside your ear.'; const e = sourceLeft('engine', this.opts()), c = sourceLeft('chatter', this.opts()); return st.anc && !st.cush ? `Cancelling kills the rumble (<b>${Math.round(e * 100)}%</b> left) but talking barely changes (<b>${Math.round(c * 100)}%</b>). Add the ear cushions.` : st.cush && !st.anc ? 'Cushions block high sounds, but the low rumble gets through. Add noise cancelling.' : st.anc && st.cush ? `Cancelling takes the low sounds, cushions take the high ones. Left: <b>${Math.round(steps[4].total() * 100)}%</b>.` : `Nothing between you and the noise: <b>100%</b>.`; },
    tip: () => 'Turn on all three noises, then Noise cancelling and Ear cushions.',
    isDone: () => Object.values(st.on).every(Boolean) && st.anc && st.cush && steps[4].total() < 0.35,
  },

  { // 6. the silence puzzle
    tab: 'Silence', head: 'Now make it silent', sub: 'Two hidden hums are playing. Set the size and timing of each flipped copy until nothing is left. Aim under 5%.',
    ctl: () => playBtn + '<div class="two">' + [rng('a1', 'Copy 1 size', 0, 120, 1, 0, COL.coral), rng('p1', 'Copy 1 timing', 0, 360, 1, 0, COL.plum), rng('a2', 'Copy 2 size', 0, 120, 1, 0, COL.coral), rng('p2', 'Copy 2 timing', 0, 360, 1, 0, COL.plum)].map(h => h.replace('class="rng"', 'class="rng col"')).join('') + '</div>',
    enter() { Object.assign(st, { noise: [{ amp: 0.8, phase: 40 }, { amp: 0.5, phase: 250 }], freqs: [110, 165], solved: false }); for (const id of ['a1', 'p1', 'a2', 'p2']) $(id).oninput = () => { this.upd(); this.sound(); }; this.upd(); },
    anti: () => [{ amp: +$('a1').value / 100, phase: +$('p1').value }, { amp: +$('a2').value / 100, phase: +$('p2').value }],
    left() { return puzzleLeft(st.noise, this.anti()); },
    upd() { $('a1v').textContent = Math.round($('a1').value) + '%'; $('p1v').textContent = $('p1').value + '°'; $('a2v').textContent = Math.round($('a2').value) + '%'; $('p2v').textContent = $('p2').value + '°'; ['a1', 'p1', 'a2', 'p2'].forEach(i => paint($(i))); if (this.left() < 0.05) st.solved = true; },
    sound() { if (!S.playing) return; const a = this.anti(); st.noise.forEach((n, i) => { audio.tone('n' + i, st.freqs[i], n.amp); audio.tone('c' + i, st.freqs[i], a[i].amp, a[i].phase + 0); }); },
    draw() { grid(); const a = this.anti(), T = 0.04, o = now * 0.0004, N = x => st.noise.reduce((s, n, i) => s + n.amp * Math.sin(TAU * (st.freqs[i] * x * T + o) + rad(n.phase)), 0), A = x => a.reduce((s, c, i) => s + c.amp * Math.sin(TAU * (st.freqs[i] * x * T + o) + rad(c.phase)), 0);
      trace(N, COL.grey, 3, 0.26); trace(A, COL.coral, 3, 0.26); trace(x => N(x) + A(x), COL.ink, 5, 0.26); label('hum', 10, 22, '#8a85a4'); label('your copy', 52, 22, COL.coral); label('what is left', 140, 22, COL.ink); },
    chips: () => [['Under 5%', st.solved]],
    say() { const L = this.left(); return L < 0.05 ? 'Silence! You made quiet by adding sound. <b>' + Math.round(L * 100) + '%</b> left.' : `Left over: <b>${Math.round(L * 100)}%</b> of the hum. A flipped copy has the same size, shifted by half a wave.`; },
    tip() { const n = st.noise, a = this.anti(), ok = i => Math.abs(a[i].amp - n[i].amp) < 0.06 && Math.min(Math.abs(wrap(a[i].phase - n[i].phase - 180)), 360 - Math.abs(wrap(a[i].phase - n[i].phase - 180))) < 12, k = ok(0) ? 1 : 0; return `Copy ${k + 1}: try size ${Math.round(n[k].amp * 100)}% and timing ${Math.round(wrap(n[k].phase + 180))}°.`; },
    isDone: () => st.solved,
    after: () => 'Cars and planes use this trick too.',
  },
];
function rad(d) { return (d * Math.PI) / 180; }

// ---- plumbing ---------------------------------------------------------------------------------------------------------------
function buildTabs() { $('tabs').innerHTML = steps.map((s, i) => `<button data-i="${i}"><b>${i + 1}</b>${s.tab}</button>`).join(''); $('tabs').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { audio.start(); audio.tap(); go(+b.dataset.i); } }; }
function refreshTabs() { [...$('tabs').children].forEach((b, i) => { b.disabled = i > S.max; b.setAttribute('aria-current', i === S.i); b.classList.toggle('done', !!S.done[i]); }); }
function go(i) {
  setPlay(false); S.i = i; S.tip = false; const s = steps[i]; $('head').textContent = s.head; $('sub').textContent = s.sub; $('ctl').classList.remove('off'); $('ask').hidden = true; $('ask').onclick = null; $('tipline').dataset.h = '';
  $('ctl').innerHTML = s.ctl(); wirePlay(); layout(); s.enter(); $('next').classList.toggle('show', !!S.done[i]); $('next').textContent = i === steps.length - 1 ? 'Play again' : 'Next'; $('hintBtn').textContent = 'Hint'; refreshTabs(); lastSay = '';
}
function complete() { if (S.done[S.i]) return; S.done[S.i] = true; S.max = Math.max(S.max, Math.min(S.i + 1, steps.length - 1)); audio.win(); $('next').classList.add('show'); $('next').textContent = S.i === steps.length - 1 ? 'Play again' : 'Next'; refreshTabs(); }
let lastSay = '';
function update() { const s = steps[S.i]; if (!s) return; if (!S.done[S.i] && s.isDone()) complete(); let h = s.say.call(s); if (S.done[S.i] && s.after) h += ' ' + s.after(); if (h !== lastSay) { lastSay = h; $('say').innerHTML = h; } chips(s.chips()); if (S.tip) { const t = s.tip(); if ($('tipline').textContent !== t) { $('tipline').dataset.h = ''; $('tipline').textContent = t; } } }
$('next').onclick = () => { audio.start(); audio.pop(); if (S.i < steps.length - 1) go(S.i + 1); else { S.done = []; S.max = 0; go(0); } };
$('hintBtn').onclick = () => { audio.tap(); S.tip = !S.tip; $('hintBtn').textContent = S.tip ? 'Hide' : 'Hint'; $('tipline').dataset.h = ''; if (S.tip) $('tipline').textContent = steps[S.i].tip(); };
const muteIcon = () => { $('mute').innerHTML = audio.muted ? '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'; }; muteIcon();
$('mute').onclick = () => { audio.start(); audio.toggle(); muteIcon(); audio.tap(); };
function begin(sound) { if (sound) { audio.start(); audio.win(); } else if (!audio.muted) audio.toggle(); muteIcon(); $('start').classList.add('gone'); setTimeout(() => { $('start').hidden = true; }, 500); go(0); }
$('startBtn').onclick = () => begin(true); $('quietBtn').onclick = () => begin(false);
addEventListener('resize', layout);

let last = performance.now();
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; now = t; const s = steps[S.i]; if (!s) return; if (s.frame) s.frame(dt); g.clearRect(0, 0, W, H); s.draw(); update(); }
buildTabs(); requestAnimationFrame(loop);
const params = new URLSearchParams(location.search);
if (params.has('skip')) { $('start').hidden = true; S.max = steps.length - 1; go(Math.min(Math.max(+params.get('scene') || 0, 0), steps.length - 1)); }
window.__q = { go, S, st, steps, audio, complete };
