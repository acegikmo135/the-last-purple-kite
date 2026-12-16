// main.js - seven sections on one long page. Each one unlocks the next. Ink-purple with neon pink and cyan.
import { SR, WIN, HOP, BIN_HZ, FRAME_S, NBINS, TUNES, DECOY, midi, noteName, column, spectrogram, peaks, pairsOf, buildIndex, renderTune, renderHum, addNoise, clipOf, identify } from './lib.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const put = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
const chip = (t, on) => `<span class="chip${on ? ' on' : ''}">${t}<i> ✓</i></span>`;
const rngH = (id, lab, min, max, step, val) => `<label class="rng"><span class="lab" id="${id}L"></span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
const fillR = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
const hz = k => k * BIN_HZ, secOf = t => (t * FRAME_S).toFixed(1);
let now = 0, index = null, active = 0;
const done = [], secs = [];

// ---- canvas helper: crisp at any pixel density ----------------------------------------------------------------------------------------
function fit(cv) { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); cv.width = Math.max(2, Math.round(r.width * d)); cv.height = Math.max(2, Math.round(r.height * d)); const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return { g, w: r.width, h: r.height }; }
// the heat colours: dark purple -> pink -> pale yellow
function heat(v) { v = clamp(v, 0, 1); const s = [[0, 11, 6, 24], [0.3, 70, 28, 150], [0.62, 255, 61, 154], [1, 255, 236, 150]]; for (let i = 1; i < s.length; i++) if (v <= s[i][0]) { const a = s[i - 1], b = s[i], k = (v - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; } return [255, 236, 150]; }
const mag2v = m => Math.sqrt(m) * 1.5;
function pictureOf(x, secs) {   // a spectrogram drawn small (one pixel per column), to be scaled up
  const cols = spectrogram(x.subarray(0, Math.round(secs * SR))), c = document.createElement('canvas'); c.width = cols.length; c.height = NBINS; const g = c.getContext('2d'), im = g.createImageData(cols.length, NBINS);
  cols.forEach((col, t) => { for (let k = 0; k < NBINS; k++) { const rgb = heat(mag2v(col[k])), o = ((NBINS - 1 - k) * cols.length + t) * 4; im.data[o] = rgb[0]; im.data[o + 1] = rgb[1]; im.data[o + 2] = rgb[2]; im.data[o + 3] = 255; } }); g.putImageData(im, 0, 0); return { cols, img: c };
}
function star(g, x, y, r, col = '#ff3d9a') { g.save(); g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); }
function axes(g, w, h, fmax = 2000) { g.fillStyle = 'rgba(190,180,230,.6)'; g.font = '11px ui-monospace, Menlo, monospace'; g.textAlign = 'left'; for (let f = 500; f < fmax; f += 500) { const y = h - f / fmax * h; g.fillText(f + ' Hz', 6, y - 3); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(190,180,230,.6)'; } }

// ---- the seven sections ----------------------------------------------------------------------------------------------------------------------
secs.push({ // 1 ------------------------------------------------------------------------------ sound is a wiggle
  title: 'Sound is a wiggle in the air', text: 'A speaker pushes the air back and forth. Pitch is how fast it wiggles. Volume is how big the wiggle is.',
  hint: 'Press play, then slide the pitch very low and very high.',
  html: `<canvas class="cv mid" id="c1"></canvas><div class="ctl">${rngH('pitch', '', 110, 880, 1, 220)}${rngH('vol', '', 5, 100, 1, 60)}<button class="go" id="play1" style="height:40px">▶ Play the tone</button><div class="chips" id="ch1"></div></div>`,
  init(s) { s.st = { f: 220, v: 60, lo: false, hi: false, heard: false }; const set = () => { s.st.f = +$('pitch').value; s.st.v = +$('vol').value; if (s.st.f <= 160) s.st.lo = true; if (s.st.f >= 700) s.st.hi = true; sound.set(s.st.f, s.st.v / 100); }; $('pitch').oninput = $('vol').oninput = set;
    $('play1').onclick = () => { if (sound.holding) { sound.release(); $('play1').textContent = '▶ Play the tone'; } else { sound.hold(s.st.f, s.st.v / 100); s.st.heard = true; $('play1').textContent = '■ Stop'; } }; },
  update(s) { const t = s.st; put($('pitchL'), `Pitch <b>${t.f} Hz</b>`); put($('volL'), `Volume <b>${t.v}%</b>`); put($('ch1'), chip('Low', t.lo) + chip('High', t.hi) + chip('Heard it', t.heard)); },
  status: s => s.done() ? 'Higher pitch means more wiggles per second. Hz is wiggles per second.' : `<b>${s.st.f} wiggles every second</b>, the note ${noteName(s.st.f)}. Higher pitch, faster wiggle.`,
  done: s => s.st.lo && s.st.hi && s.st.heard,
  draw(s, c) { const { g, w, h } = c; g.clearRect(0, 0, w, h); const amp = s.st.v / 100 * h * 0.4, cyc = s.st.f * 0.025; g.strokeStyle = '#2be3ff'; g.shadowColor = '#2be3ff'; g.shadowBlur = 12; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= w; x += 2) { const y = h / 2 - amp * Math.sin(x / w * cyc * 6.2832 - now * 8); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.shadowBlur = 0; g.fillStyle = 'rgba(190,180,230,.7)'; g.font = '11px ui-monospace, Menlo, monospace'; g.fillText('a quarter-second slice of air pressure', 8, h - 8); }, live: true });

secs.push({ // 2 ------------------------------------------------------------------------------ two hidden tones
  title: 'Find the two hidden notes', text: 'Real sounds are mixes. A Fourier transform sorts a mix by pitch. Tall bars are loud pitches. Tap the two tallest.',
  hint: 'Press play to hear the mix. The two tall spikes are the notes.',
  html: `<canvas class="cv mid" id="c2"></canvas><div class="ctl"><button class="go" id="play2" style="height:40px">▶ Play the mix</button><div class="chips" id="ch2"></div></div>`,
  init(s) { const m1 = 55 + Math.floor(Math.random() * 10), m2 = m1 + 7 + Math.floor(Math.random() * 8); s.st = { tones: [midi(m1), midi(m2)], found: [false, false], miss: 0, last: '' };
    const x = new Float32Array(SR * 2); for (const f of s.st.tones) for (let i = 0; i < x.length; i++) x[i] += 0.4 * Math.sin(6.2832 * f * i / SR) + 0.12 * Math.sin(6.2832 * 2 * f * i / SR); s.st.x = x; s.st.cols = column(x, 1000);
    $('play2').onclick = () => { if (sound.busy) { sound.stop(); $('play2').textContent = '▶ Play the mix'; } else { sound.play(x, () => { $('play2').textContent = '▶ Play the mix'; }); $('play2').textContent = '■ Stop'; } };
    const tap = e => { const r = $('c2').getBoundingClientRect(), f = (e.clientX - r.left) / r.width * (NBINS * BIN_HZ); let hit = -1; s.st.tones.forEach((t, k) => { if (Math.abs(t - f) < 55 && !s.st.found[k]) hit = k; }); if (hit >= 0) { s.st.found[hit] = true; s.st.last = `That is ${noteName(s.st.tones[hit])}, about ${Math.round(s.st.tones[hit])} Hz.`; sound.note(s.st.tones[hit], 0.6, 0.15); } else { s.st.miss++; s.st.last = 'Nothing tall there. Look for the spikes.'; sound.blip(220); } }; $('c2').addEventListener('pointerdown', tap); },
  update(s) { put($('ch2'), chip('Note 1', s.st.found[0]) + chip('Note 2', s.st.found[1])); },
  status: s => s.done() ? 'You just did what the transform does: split one messy sound into its notes.' : s.st.last || 'Tap a tall bar. The small bumps at double the pitch are echoes of the note.',
  done: s => s.st.found[0] && s.st.found[1], dirty: true,
  draw(s, c) { const { g, w, h } = c; g.clearRect(0, 0, w, h); const col = s.st.cols, bw = w / NBINS; for (let k = 0; k < NBINS; k++) { const v = clamp(col[k] * 1.6 + 0.01, 0, 1), bh = v * (h - 24); const gr = g.createLinearGradient(0, h, 0, h - bh); gr.addColorStop(0, '#5a34b8'); gr.addColorStop(1, '#ff3d9a'); g.fillStyle = gr; g.fillRect(k * bw + 0.5, h - 18 - bh, Math.max(1, bw - 1), bh); }
    g.fillStyle = 'rgba(190,180,230,.7)'; g.font = '11px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; for (let f = 0; f <= 2000; f += 500) { g.fillText(f + ' Hz', clamp(f / 2000 * w, 22, w - 24), h - 4); }
    s.st.tones.forEach((t, k) => { if (!s.st.found[k]) return; const x = t / (NBINS * BIN_HZ) * w; g.fillStyle = '#b8ff5c'; g.fillText(noteName(t) + ' ✓', clamp(x, 20, w - 24), 14); g.fillRect(x - 0.5, 20, 1, h - 40); }); g.textAlign = 'left'; } });

const KEYS = [60, 62, 64, 65, 67, 69, 71, 72];
secs.push({ // 3 ------------------------------------------------------------------------------ spectrogram + keyboard
  title: 'Turn sound into a picture', text: 'Do the transform again and again, a slice every 32 milliseconds, and paint the result. Time runs left to right, pitch runs up.',
  hint: 'Press a few keys. Hold one to draw a line. Try two at once.',
  html: `<canvas class="cv mid" id="c3"></canvas><div class="ctl"><div class="keys" id="keys">${KEYS.map((m, k) => `<button data-m="${m}" aria-label="${noteName(midi(m))}">${noteName(midi(m))}</button>`).join('')}</div><button class="ghost" id="tune3" style="height:40px">▶ Or play a little tune</button><div class="chips" id="ch3"></div></div>`,
  init(s) { s.st = { used: new Set(), act: new Map(), ring: new Float32Array(WIN), acc: 0, last: 0, tune: null, tx: null, hasInk: false };
    const down = (m, b) => { if (s.st.act.has(m)) return; s.st.act.set(m, { f: midi(m), ph: 0, a: 0 }); s.st.used.add(m); sound.hold(midi(m), 0.6); b.classList.add('down'); }, up = (m, b) => { s.st.act.delete(m); b.classList.remove('down'); if (!s.st.act.size) sound.release(); else { const [first] = s.st.act.values(); sound.hold(first.f, 0.6); } };
    for (const b of $('keys').children) { const m = +b.dataset.m; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); down(m, b); }); b.addEventListener('pointerup', () => up(m, b)); b.addEventListener('pointercancel', () => up(m, b)); b.addEventListener('lostpointercapture', () => up(m, b)); }
    $('tune3').onclick = () => { s.st.tx = clipOf(renderTune(TUNES[0]), 0, 4); s.st.tune = { t0: now }; sound.play(s.st.tx, () => { s.st.tune = null; }); }; },
  update(s) { put($('ch3'), chip('3 different notes', s.st.used.size >= 3)); },
  status: s => s.done() ? 'See the lines? Each note is a bright line at its pitch. A song is a picture of lines.' : `${s.st.used.size} of 3 different notes. Two notes at once draw two lines.`,
  done: s => s.st.used.size >= 3, live: true,
  step(s, c) { const st = s.st, { g, w, h } = c; const colW = 2, dt = Math.min(now - st.last, 0.1); st.last = now; st.acc += dt; let n = 0;
    while (st.acc >= FRAME_S && n < 4) { st.acc -= FRAME_S; n++;
      let col; if (st.tune) { const i = Math.floor((now - st.tune.t0) / FRAME_S); col = i * HOP + WIN <= st.tx.length ? column(st.tx, i * HOP) : new Float32Array(NBINS); }
      else { st.ring.copyWithin(0, HOP); for (let i = 0; i < HOP; i++) { let v = 0; for (const a of st.act.values()) { a.a = Math.min(1, a.a + 0.02); a.ph += 6.2832 * a.f / SR; v += 0.45 * a.a * (Math.sin(a.ph) + 0.25 * Math.sin(2 * a.ph)); } st.ring[WIN - HOP + i] = v; } col = column(st.ring, 0); }
      g.setTransform(1, 0, 0, 1, 0, 0); const cw = c.cv.width, ch = c.cv.height, d = cw / w; g.drawImage(c.cv, -colW * d, 0); g.fillStyle = '#0a0615'; g.fillRect(cw - colW * d, 0, colW * d, ch);
      for (let k = 0; k < NBINS; k++) { const rgb = heat(mag2v(col[k])); if (rgb[0] < 14) continue; g.fillStyle = `rgb(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0})`; g.fillRect(cw - colW * d, ch - (k + 1) * ch / NBINS, colW * d, Math.ceil(ch / NBINS)); }
      g.setTransform(d, 0, 0, d, 0, 0); } },
  draw(s, c) { s.step(s, c); c.g.fillStyle = 'rgba(190,180,230,.6)'; } });

let PIC0 = null, PIC1 = null;
const OPTS4 = ['All of it', 'About half', 'Under 5%'];
secs.push({ // 4 ------------------------------------------------------------------------------ keep only the brightest dots
  title: 'Throw away almost everything', text: 'This is a tune as a picture. Shazam keeps only the loudest dot in each neighbourhood, the stars. Guess how much it keeps.',
  hint: 'Guess first. Then slide the stars down and play only the stars.',
  html: `<canvas class="cv mid" id="c4"></canvas><div class="ctl"><div class="q" id="q4">${OPTS4.map((o, k) => `<button class="opt" data-k="${k}">${o}</button>`).join('')}</div>${rngH('per', '', 1, 30, 1, 30)}<button class="ghost" id="hear4" style="height:40px">▶ Hear only the stars</button></div>`,
  init(s) { PIC0 = PIC0 || pictureOf(index.info[0].x, 6); s.st = { pick: -1, per: 30, low: false, heard: false, stars: peaks(PIC0.cols, 30) };
    $('q4').onclick = e => { const b = e.target.closest('button'); if (!b || s.st.pick >= 0) return; s.st.pick = +b.dataset.k; [...$('q4').children].forEach((x, k) => x.classList.add(k === 2 ? 'right' : (k === s.st.pick ? 'wrong' : 'x'))); sound.pop(); };
    $('per').oninput = () => { s.st.per = +$('per').value; s.st.stars = peaks(PIC0.cols, s.st.per); if (s.st.per <= 8) s.st.low = true; };
    $('hear4').onclick = () => { const x = new Float32Array(6 * SR); for (const p of s.st.stars) { const i0 = Math.round(p.t * HOP), f = hz(p.k), n = Math.round(0.09 * SR); for (let i = 0; i < n && i0 + i < x.length; i++) x[i0 + i] += 0.25 * Math.sin(6.2832 * f * i / SR) * Math.sin(Math.PI * i / n); } let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= Math.max(1, m); s.st.heard = true; sound.play(x); }; },
  update(s) { const t = s.st, q = t.pick >= 0; $('per').disabled = !q; $('hear4').disabled = !q; put($('perL'), `Stars <b>${t.per}</b> / second`); },
  status(s) { const t = s.st, dots = PIC0.cols.length * NBINS, pc = t.stars.length / dots * 100; if (t.pick < 0) return 'Pick one. The picture has ' + dots.toLocaleString() + ' dots.'; if (s.done()) return `${t.stars.length} stars out of ${dots.toLocaleString()} dots: ${pc.toFixed(1)}%. Still enough to name the tune.`; return `${t.pick === 2 ? 'Yes. ' : 'Not quite. '}Now <b>${t.stars.length} stars</b> of ${dots.toLocaleString()} dots (${pc.toFixed(1)}%). Slide to 8 or fewer.`; },
  done: s => s.st.pick >= 0 && s.st.low, dirty: true,
  draw(s, c) { const { g, w, h } = c; g.clearRect(0, 0, w, h); g.imageSmoothingEnabled = true; g.drawImage(PIC0.img, 0, 0, w, h); g.fillStyle = 'rgba(8,4,18,.45)'; g.fillRect(0, 0, w, h); axes(g, w, h); const nt = PIC0.cols.length; for (const p of s.st.stars) star(g, (p.t + 0.5) / nt * w, h - (p.k + 0.5) / NBINS * h, 3.2, '#2be3ff'); } });

secs.push({ // 5 ------------------------------------------------------------------------------ pairs of stars
  title: 'Tie the stars into pairs', text: 'One star alone is too common. So pick a star, and join it to a few stars just after it. Each pair becomes one number.',
  hint: 'Tap any star. Lines show which stars it is joined to.',
  html: `<canvas class="cv mid" id="c5"></canvas><div class="ctl"><div class="chips" id="ch5"></div></div>`,
  init(s) { PIC1 = PIC1 || pictureOf(index.info[1].x, 6); const stars = peaks(PIC1.cols, 8), pairs = pairsOf(stars); s.st = { stars, pairs, sel: null, used: new Set(), rect: null };
    $('c5').addEventListener('pointerdown', e => { const r = $('c5').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, nt = PIC1.cols.length; let best = null, bd = 1e9; for (const p of stars) { const dx = (p.t + 0.5) / nt * r.width - x, dy = r.height - (p.k + 0.5) / NBINS * r.height - y, d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = p; } } if (best && bd < 34) { s.st.sel = best; const n = pairs.filter(p => p.a === best).length; if (n) s.st.used.add(best); sound.note(hz(best.k), 0.4, 0.12); } }); },
  update(s) { put($('ch5'), chip('Join 3 different stars', s.st.used.size >= 3)); },
  status(s) { const t = s.st; if (s.done()) return 'A song becomes thousands of these pairs. Pairs are rare, so matching them is a strong clue.'; if (!t.sel) return 'Tap a bright star.'; const ps = t.pairs.filter(p => p.a === t.sel); if (!ps.length) return 'This one is too near the end to have partners. Try another.'; return `<b>${noteName(hz(t.sel.k))}</b> is joined to ` + ps.slice(0, 3).map(p => `${noteName(hz(p.b.k))} (${((p.b.t - p.a.t) * FRAME_S).toFixed(1)} s later)`).join(', ') + '. Each pair is one number.'; },
  done: s => s.st.used.size >= 3, dirty: true,
  draw(s, c) { const { g, w, h } = c, t = s.st, nt = PIC1.cols.length, X = p => (p.t + 0.5) / nt * w, Y = p => h - (p.k + 0.5) / NBINS * h; g.clearRect(0, 0, w, h); g.drawImage(PIC1.img, 0, 0, w, h); g.fillStyle = 'rgba(8,4,18,.55)'; g.fillRect(0, 0, w, h); axes(g, w, h);
    if (t.sel) { g.strokeStyle = '#2be3ff'; g.lineWidth = 2; g.shadowColor = '#2be3ff'; g.shadowBlur = 8; for (const p of t.pairs) if (p.a === t.sel) { g.beginPath(); g.moveTo(X(p.a), Y(p.a)); g.lineTo(X(p.b), Y(p.b)); g.stroke(); } g.shadowBlur = 0; }
    for (const p of t.stars) star(g, X(p), Y(p), p === t.sel ? 6 : 3.4, p === t.sel ? '#ff3d9a' : t.pairs.some(q => q.a === t.sel && q.b === p) ? '#2be3ff' : '#c9c0ee'); } });

let sixClip = null;
const CHOICES = [...TUNES.map(t => t.name), 'Decoy: same notes, shuffled'];
secs.push({ // 6 ------------------------------------------------------------------------------ the match
  title: 'Match it, even through a noisy cafe', text: 'Every pair in your clip votes for a spot in a song. If hundreds of votes pile onto one spot, it is a match. Pick a mystery clip and make it noisy.',
  hint: 'Find a noisy clip that is still found, then find a way to fool it.',
  html: `<canvas class="cv low" id="c6"></canvas><div class="ctl"><div class="chips" id="pick6">${CHOICES.map((n, k) => `<button class="pill" data-k="${k}" aria-pressed="false">${n.replace('Decoy: same notes, shuffled', 'Decoy')}</button>`).join('')}</div>${rngH('noise', '', 0, 100, 1, 30)}<button class="pill" id="cafe" aria-pressed="false">Cafe chatter</button><button class="ghost" id="listen6" style="height:40px">▶ Listen</button><button class="go" id="id6" style="height:40px">Identify</button><div class="chips" id="ch6"></div></div>`,
  init(s) { s.st = { k: 0, noise: 30, cafe: false, res: null, ok: false, fooled: false, clip: null, off: 0 }; const mk = () => { const tn = k => k < 6 ? TUNES[k] : DECOY, x = k => k < 6 ? index.info[k].x : renderTune(DECOY); const len = x(s.st.k).length / SR, off = Math.random() * (len - 5.2) + 0.1; s.st.off = off; s.st.base = clipOf(x(s.st.k), off, 5); s.st.res = null; };
    mk(); const clip = () => addNoise(s.st.base, s.st.noise / 100, s.st.cafe, 7 + (Math.random() * 1000 | 0));
    $('pick6').onclick = e => { const b = e.target.closest('button'); if (!b) return; s.st.k = +b.dataset.k; mk(); sound.blip(500 + 60 * s.st.k); };
    $('noise').oninput = () => { s.st.noise = +$('noise').value; s.st.res = null; }; $('cafe').onclick = () => { s.st.cafe = !s.st.cafe; s.st.res = null; sound.blip(600); };
    $('listen6').onclick = () => { s.st.heard = clip(); sound.play(s.st.heard); };
    $('id6').onclick = () => { const c = clip(), r = identify(index, c); s.st.res = r; const right = r.id === (s.st.k < 6 ? s.st.k : -2); if (right && s.st.noise >= 50) s.st.ok = true; if (r.id !== s.st.k && s.st.k < 6 || (s.st.k === 6 && r.id === -1)) s.st.fooled = true; (r.id >= 0 ? sound.blip(880) : sound.blip(200)); }; },
  update(s) { const t = s.st; [...$('pick6').children].forEach((b, k) => b.setAttribute('aria-pressed', k === t.k)); $('cafe').setAttribute('aria-pressed', t.cafe); put($('noiseL'), `Noise <b>${t.noise}%</b>`); put($('ch6'), chip('Found it at 50%+ noise', t.ok) + chip('Fooled it', t.fooled)); },
  status(s) { const t = s.st, r = t.res; if (s.done()) return 'Pairs that agree on one spot win. Noise only adds random votes, so the spike survives.'; if (!r) return `Mystery clip: 5 seconds of <b>${CHOICES[t.k].split(':')[0]}</b>, noise ${t.noise}%. Press Identify.`; if (r.id < 0) return `<b>No match.</b> Only ${r.votes} pairs agree. Not enough to be sure.`; return `<b>${TUNES[r.id].name}</b>, starting at ${(r.best.off * FRAME_S).toFixed(1)} s. <b>${r.votes}</b> pairs agree${r.id === t.k ? '. Right.' : '. Wrong tune.'}`; },
  done: s => s.st.ok && s.st.fooled, dirty: true,
  draw(s, c) { const { g, w, h } = c, r = s.st.res; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(190,180,230,.6)'; g.font = '11px ui-monospace, Menlo, monospace'; g.textAlign = 'left';
    if (!r) { g.fillText('Votes will appear here.', 10, h / 2); return; }
    if (!r.best) { g.fillText('No pairs agree on anything.', 10, h / 2); return; }
    const hist = r.hist, B = 60, bins = new Float32Array(B); const len = index.info[r.best.id].x.length / SR; for (const [off, n] of hist) { const sec = off * FRAME_S, k = clamp(Math.floor(sec / len * B), 0, B - 1); bins[k] += n; } const mx = Math.max(...bins, 30);
    for (let k = 0; k < B; k++) { const bh = bins[k] / mx * (h - 26), win = r.id >= 0 && bins[k] === Math.max(...bins); g.fillStyle = win ? '#b8ff5c' : '#5a34b8'; g.shadowColor = win ? '#b8ff5c' : 'transparent'; g.shadowBlur = win ? 12 : 0; g.fillRect(k * w / B + 1, h - 16 - bh, w / B - 2, bh); } g.shadowBlur = 0;
    g.fillStyle = 'rgba(190,180,230,.7)'; g.fillText(`${TUNES[r.best.id].name}: where in the song the clip seems to start`, 8, h - 3); } });

secs.push({ // 7 ------------------------------------------------------------------------------ why humming fails
  title: 'Why can’t it name a song you hum?', text: 'It matches exact stars and exact timing from a recording. A hum has the right notes but the wrong sound and the wrong rhythm. Try both.',
  hint: 'Press both buttons.',
  html: `<div class="ctl"><button class="go" id="hum" style="height:44px">Hum the tune</button><button class="go" id="real" style="height:44px">Play the real recording</button><div class="chips" id="ch7"></div></div><ol class="recap"><li>Sound is a wiggle. Pitch is how fast.</li><li>A Fourier transform sorts a sound into pitches.</li><li>Do it every 32 ms and you get a picture.</li><li>Keep only the loudest dots, the stars.</li><li>Join stars into pairs. Each pair is a number.</li><li>Pairs vote for a spot in a song. A big pile of votes is the answer.</li></ol>`,
  init(s) { s.st = { hum: null, real: null }; const run = which => { const x = which === 'hum' ? renderHum(TUNES[0]) : renderTune(TUNES[0]), clip = which === 'hum' ? clipOf(x, 1, 5) : addNoise(clipOf(x, 3, 5), 0.3, true, 9); sound.play(clip); s.st[which] = identify(index, clip); }; $('hum').onclick = () => run('hum'); $('real').onclick = () => run('real'); },
  update(s) { put($('ch7'), chip('Hum tried', !!s.st.hum) + chip('Recording tried', !!s.st.real)); },
  status(s) { const t = s.st; if (t.hum && t.real) return `Hum: ${t.hum.id < 0 ? '<b>no match</b>' : 'matched ' + TUNES[t.hum.id].name} (${t.hum.votes} pairs). Recording: <b>${t.real.id >= 0 ? TUNES[t.real.id].name : 'no match'}</b> (${t.real.votes}). Same tune, different sound.`; if (t.hum) return `The hum: <b>${t.hum.id < 0 ? 'no match' : TUNES[t.hum.id].name}</b>, only ${t.hum.votes} pairs agree. Now the real recording.`; if (t.real) return `The recording, with cafe noise: <b>${t.real.id >= 0 ? TUNES[t.real.id].name : 'no match'}</b>, ${t.real.votes} pairs. Now try the hum.`; return 'Same tune, two sounds. See which one it names.'; },
  done: s => !!s.st.hum && !!s.st.real, last: true });

// ---- building the page ------------------------------------------------------------------------------------------------------------------------
const MIC = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>', MUTED = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
const paintMute = () => { $('mute').innerHTML = sound.muted ? MUTED : MIC; }; $('mute').onclick = () => { sound.toggle(); paintMute(); }; paintMute();
$('dots').innerHTML = secs.map(() => '<i></i>').join('');
function mount() {
  const page = $('page');
  secs.forEach((s, i) => { const el = document.createElement('section'); el.className = 'card locked'; el.id = 's' + (i + 1);
    el.innerHTML = `<div class="num">0${i + 1}</div><h2>${s.title}</h2><p class="lead">${s.text}</p>${s.html}<p class="status" id="st${i}" aria-live="polite"></p><div class="foot"><button class="ghost" data-hint>Hint</button><span class="sp"></span><button class="go" data-next disabled>${s.last ? 'Finish' : 'Next ↓'}</button></div>`; page.appendChild(el); s.el = el; s.hintUntil = 0; });
  const end = document.createElement('section'); end.id = 'end'; end.className = 'card locked'; end.innerHTML = `<div class="num">END</div><h2>That is how a phone names a song</h2><p class="lead">Sound, to a picture, to stars, to pairs, to votes. No magic, only patterns. Everything you saw and heard here was made in code.</p><div class="foot"><button class="go" id="again">Start over</button><span class="sp"></span></div>`; page.appendChild(end); $('again').onclick = () => { scrollTo({ top: 0 }); location.reload(); };
  secs.forEach((s, i) => { const d0 = s.done; s.done = () => d0(s); s.init(s); s.cv = s.el.querySelector('canvas'); s.el.querySelector('[data-hint]').onclick = () => { s.hintUntil = now + 7; }; s.el.querySelector('[data-next]').onclick = () => unlock(i + 1, true);
    s.el.querySelectorAll('input[type=range]').forEach(r => { fillR(r); r.addEventListener('input', () => fillR(r)); }); });
  secs.forEach(s => { const io = new IntersectionObserver(es => { s.vis = es[0].isIntersecting; }, { threshold: 0.05 }); io.observe(s.el); });
  relayout(); unlockOnly(0);
}
function relayout() { secs.forEach(s => { if (s.cv) { s.c = fit(s.cv); s.c.cv = s.cv; s.needs = true; } }); }
addEventListener('resize', () => { relayout(); });
function unlockOnly(i) { active = i; secs.forEach((s, k) => { s.el.classList.toggle('locked', k > i); s.el.classList.toggle('cur', k === i); }); $('end').classList.toggle('locked', i < secs.length); [...$('dots').children].forEach((d, k) => { d.className = k === i ? 'on' : done[k] ? 'done' : ''; }); }
function unlock(i, scroll) { if (i >= secs.length) { $('end').classList.remove('locked'); active = secs.length; sound.win(); if (scroll) $('end').scrollIntoView({ behavior: 'smooth', block: 'start' }); updateDots(); return; } unlockOnly(i); if (scroll) secs[i].el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function updateDots() { [...$('dots').children].forEach((d, k) => { d.className = k === active ? 'on' : done[k] ? 'done' : ''; }); }
function tick(t) {
  now = t / 1000;
  secs.forEach((s, i) => { if (!s.st || i > active) return; s.update?.(s); const d = !!done[i] || !!s.done(s); if (d && !done[i]) { done[i] = true; sound.pop(); updateDots(); } s.el.querySelector('[data-next]').disabled = !done[i];
    put($('st' + i), now < s.hintUntil ? s.hint : s.status(s)); if (s.c && (s.vis || s.needs) && (s.live || s.dirty || s.needs)) { s.draw(s, s.c); s.needs = false; } });
  heroDraw(); requestAnimationFrame(tick);
}
// the hero: a few soft waves
function heroDraw() { const cv = $('heroCv'); if (!cv._w || cv._w !== cv.clientWidth) { cv._c = fit(cv); cv._w = cv.clientWidth; } const { g, w, h } = cv._c; g.clearRect(0, 0, w, h); for (let k = 0; k < 4; k++) { g.strokeStyle = ['rgba(255,61,154,.5)', 'rgba(43,227,255,.4)', 'rgba(139,92,255,.4)', 'rgba(255,61,154,.2)'][k]; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= w; x += 4) { const y = h * (0.78 - k * 0.05) + Math.sin(x / (50 + k * 22) + now * (0.8 + k * 0.3)) * (14 + k * 6) * Math.sin(x / w * 3.14); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }

$('begin').onclick = async () => { sound.start(); $('begin').disabled = true; $('begin').textContent = 'Loading…'; await new Promise(r => setTimeout(r, 30)); if (!index) { index = buildIndex(TUNES); mount(); } $('begin').textContent = 'Start listening'; $('begin').disabled = false; $('s1').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
requestAnimationFrame(tick);
window.__sh = { secs, done, unlock, sound, get index() { return index; }, get active() { return active; }, begin: () => $('begin').click() };
if (new URLSearchParams(location.search).get('skip')) { index = buildIndex(TUNES); mount(); }
