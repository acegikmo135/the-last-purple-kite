// ---------------------------------------------------------------------------
// main.js - seven small scenes. Each one builds its own interface inside #box.
//   1 switches -> 2 colour -> 3 pixel grid -> 4 size & shades -> 5 compression -> 6 video -> 7 your photo
// ---------------------------------------------------------------------------
import { toBits, fromBits, bitString, hex2, fmtBytes, commas, colourGap, quantize, sunset, sampleSunset, rawSize, HEART, gridMatch, jpegLike, sunsetGray, FRAMES, videoFrame, changedPixels, clamp } from './lib.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id), box = $('box');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = { i: -1, time: 0, undo: [], tw: [], lastAct: 0, busy: false };
const TOOLS = ['undoBtn', 'clearBtn', 'showBtn', 'lostBtn', 'changeBtn', 'playBtn', 'photoBtn'];

// ---- small helpers ----------------------------------------------------------------------------------------------------
const live = t => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = t; }, 30); };
function caption(a, b = '') { const c = $('caption'); if (c.textContent !== a) { c.textContent = a; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); } $('hint').textContent = b; live(a + '. ' + b); }
function showNext(label = 'Next', quiet = false) { const b = $('nextBtn'); b.querySelector('.t').textContent = label; b.classList.add('show', 'pulse'); if (!quiet) sound.win(); }
const paintRange = r => { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'); };
const flash = id => { $(id).classList.add('flash'); setTimeout(() => $(id).classList.remove('flash'), 2800); };
const hot = el => { if (!el) return; el.classList.add('hot'); setTimeout(() => el.classList.remove('hot'), 2800); };
function tween(dur, fn, done) { S.tw.push({ t: 0, dur: reduce ? 0.01 : dur, fn, done }); }
function stepTweens(dt) { for (const w of S.tw) { w.t += dt / w.dur; const t = Math.min(1, w.t); w.fn(t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2); } const fin = S.tw.filter(w => w.t >= 1); S.tw = S.tw.filter(w => w.t < 1); fin.forEach(w => w.done && w.done()); }
const rgb = c => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
function putPixels(canvas, data, n) { canvas.width = n; canvas.height = n; canvas.getContext('2d').putImageData(new ImageData(data, n, n), 0, 0); }
const wait = (ms, fn) => { const at = S.i; setTimeout(() => { if (!S.busy && S.i === at) fn(); }, ms); };
const pushUndo = snap => { S.undo.push(snap); if (S.undo.length > 60) S.undo.shift(); };

// ---- the scenes -------------------------------------------------------------------------------------------------------
const PV = [128, 64, 32, 16, 8, 4, 2, 1];
const scenes = [
  { // 1. a switch is a bit; eight make a number
    name: 'bits', tools: ['clearBtn'],
    enter() {
      this.bits = Array(8).fill(0); this.goals = [5, 37, 255]; this.g = 0; this.done = false; this.lock = false;
      box.innerHTML = `<div class="sws" id="sws">${PV.map((pv, i) => `<button class="sw" data-i="${i}" aria-pressed="false" aria-label="Switch worth ${pv}"><span class="pv">${pv}</span><span class="rail"><i></i></span><span class="bv">0</span></button>`).join('')}</div>
        <div class="sum"><span class="big" id="dec">0</span></div><p class="stat mono" id="eq" style="--l:2">&nbsp;</p>
        <div class="row"><div class="shade" id="shade"></div><span class="goal" id="goal"></span></div>`;
      $('sws').onclick = e => { const b = e.target.closest('.sw'); if (b) this.flip(+b.dataset.i); };
      caption('A switch is on or off', 'On is 1. Off is 0. That is a bit.'); this.render(); this.setGoal();
    },
    value() { return fromBits(this.bits); },
    flip(i) { if (this.lock) return; this.bits[i] ^= 1; this.bits[i] ? sound.add(i) : sound.off(); this.render(); this.check(); },
    render() {
      const v = this.value(); document.querySelectorAll('.sw').forEach((b, i) => { b.setAttribute('aria-pressed', !!this.bits[i]); b.querySelector('.bv').textContent = this.bits[i]; });
      $('dec').textContent = v; const on = PV.filter((_, i) => this.bits[i]); $('eq').textContent = on.length ? on.join(' + ') + (on.length > 1 ? ' = ' + v : '') : 'every switch is off';
      $('shade').style.background = `rgb(${v},${v},${v})`;
    },
    setGoal() { const el = $('goal'); el.classList.remove('ok'); el.textContent = this.g < this.goals.length ? `Make the number ${this.goals[this.g]}` : 'Done'; },
    check() {
      if (this.done || this.g >= this.goals.length || this.value() !== this.goals[this.g]) return;
      $('goal').classList.add('ok'); $('goal').textContent = `${this.goals[this.g]}. Yes!`; sound.step(); this.lock = true; this.g++;
      if (this.g === 1) caption('Now a bigger one', 'Each switch is worth double the one to its right.'); else if (this.g === 2) caption('Now the biggest', 'Can you make 255? Think: what if every switch is on?');
      wait(1300, () => { this.lock = false; if (this.g < this.goals.length) this.setGoal(); else { this.done = true; $('goal').textContent = '8 switches = 256 numbers'; caption('That is one byte', 'Eight switches. 256 numbers, from 0 to 255. The grey square is that number as brightness.'); showNext(); } });
    },
    wrong() { const goal = this.goals[Math.min(this.g, this.goals.length - 1)], want = toBits(goal); return want.findIndex((b, i) => b !== this.bits[i]); },
    hint() {
      if (this.done) return { text: 'You have made a byte. Press Next.' };
      const goal = this.goals[this.g], need = PV.filter((_, i) => toBits(goal)[i]);
      if (!this.bits.some(Boolean)) return { text: 'Tap a switch. Up means ON (1), down means OFF (0).\nWhen a switch is on, it adds its number (the one above it).', show: () => hot(document.querySelector('.sw .rail')), doit: () => this.flip(this.wrong() >= 0 ? this.wrong() : 7), doLabel: 'Flip one for me' };
      const i = this.wrong();
      return { text: `Make ${goal}: switch on ${need.join(' + ')}${need.length > 1 ? ' (that adds up to ' + goal + ')' : ''}.\nAll the other switches stay off.${i >= 0 ? '' : ''}`, show: () => i >= 0 && hot(document.querySelectorAll('.sw .rail')[i]), showLabel: 'Which switch?', doit: () => i >= 0 && this.flip(i), doLabel: 'Flip the next one' };
    },
  },

  { // 2. a colour is three bytes
    name: 'colour', tools: [],
    enter() {
      this.goals = [{ n: 'yellow', c: [255, 225, 0], t: 'Red light and green light together look yellow.' }, { n: 'teal', c: [31, 158, 143], t: 'Teal is mostly green and blue, with a little red.' }, { n: 'orange', c: [228, 87, 46], t: 'Orange is a lot of red, some green and very little blue.' }];
      this.g = 0; this.done = false; this.lock = false; this.v = [128, 128, 128];
      const ch = [['R', '#e0402a'], ['G', '#2a9d4a'], ['B', '#2f6fe0']];
      box.innerHTML = `<div class="swatches"><div id="mine"><span>Yours</span></div><div id="goalc"><span id="goaln">Goal</span></div></div>` +
        ch.map(([n, c], i) => `<div class="chan"><span class="n" style="color:${c}">${n}</span><div><div class="top"><span class="byte" id="by${i}"></span><span class="dec" id="de${i}"></span></div><input type="range" id="ch${i}" min="0" max="255" value="128" style="--c:${c}" aria-label="${['Red', 'Green', 'Blue'][i]} from 0 to 255"></div></div>`).join('') +
        `<p class="stat" id="st" style="--l:3"></p>`;
      for (let i = 0; i < 3; i++) $('ch' + i).addEventListener('input', () => { S.lastAct = performance.now(); this.v[i] = +$('ch' + i).value; this.render(); this.check(); });
      caption('A colour is three numbers', 'Red, green and blue light. Each is one byte, 0 to 255.'); this.setGoal(); this.render();
    },
    setGoal() { const g = this.goals[this.g]; $('goalc').style.background = rgb(g.c); $('goaln').textContent = 'Goal: ' + g.n; $('st').innerHTML = `Mix <b>${g.n}</b>. ${g.t}`; },
    render() { this.v.forEach((v, i) => { $('by' + i).textContent = bitString(v); $('de' + i).textContent = v; $('ch' + i).value = v; paintRange($('ch' + i)); }); $('mine').style.background = rgb(this.v); },
    check() {
      if (this.done || this.lock) return; const g = this.goals[this.g]; if (colourGap(this.v, g.c) > 26) return;
      this.lock = true; sound.step(); $('goaln').textContent = 'Yes, ' + g.n + '!'; this.g++;
      wait(1400, () => { this.lock = false; if (this.g < this.goals.length) { this.setGoal(); if (this.g === 1) caption('Now a cooler colour', 'Same three sliders, different mix.'); else caption('One more', 'Three numbers is all a colour ever is.'); } else { this.done = true; $('st').innerHTML = `Your colour is <b>#${this.v.map(hex2).join('')}</b>. That is the code websites use.`; caption('Three bytes make one pixel', '256 × 256 × 256 = 16,777,216 colours.'); showNext(); } });
    },
    hint() {
      if (this.done) return { text: 'Every pixel on your screen is three numbers like these. Press Next.' };
      const g = this.goals[this.g], names = ['Red', 'Green', 'Blue']; let worst = 0; for (let i = 1; i < 3; i++) if (Math.abs(this.v[i] - g.c[i]) > Math.abs(this.v[worst] - g.c[worst])) worst = i;
      const to = g.c[worst];
      return { text: `${g.t}\nTry about R ${g.c[0]}, G ${g.c[1]}, B ${g.c[2]}.\nMost off right now: ${names[worst]} (${this.v[worst]}, it should be near ${to}).`, show: () => hot($('ch' + worst).parentElement), showLabel: 'Which slider?', doit: () => { const a = this.v[worst]; tween(0.6, e => { this.v[worst] = Math.round(a + (to - a) * e); this.render(); }, () => this.check()); }, doLabel: `Set ${names[worst]} for me` };
    },
  },

  { // 3. a picture is a grid of pixels
    name: 'grid', tools: ['undoBtn', 'clearBtn', 'showBtn'],
    enter() {
      this.g = Array.from({ length: 8 }, () => Array(8).fill(0)); this.done = false; this.digits = true; this.paint = null; S.undo = [];
      box.style.setProperty('--rsv', '70px');
      box.innerHTML = `<div class="grid"><canvas class="px sq" id="cv" aria-label="An eight by eight grid. Tap a square to switch it between 0 and 1."></canvas><div class="side"><canvas class="px" id="goalcv"></canvas><span class="cap">Goal</span><div class="bytes" id="bytes"></div></div></div><p class="stat" id="st" style="--l:2"></p>`;
      const cv = $('cv'); cv.style.setProperty('--rsv', '70px'); this.fit();
      cv.addEventListener('pointerdown', e => { if (this.done) return; cv.setPointerCapture(e.pointerId); const c = this.cell(e); if (!c) return; pushUndo(this.g.map(r => r.slice())); this.paint = 1 - this.g[c.y][c.x]; this.set(c); sound.tap(); });
      cv.addEventListener('pointermove', e => { if (this.paint === null) return; const c = this.cell(e); if (c) this.set(c); });
      const up = () => { this.paint = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      const gc = $('goalcv'); gc.width = gc.height = 8; const g2 = gc.getContext('2d'); HEART.forEach((r, y) => r.forEach((v, x) => { g2.fillStyle = v ? '#14202b' : '#fbf8f1'; g2.fillRect(x, y, 1, 1); }));
      caption('A picture is a grid of squares', 'Tap squares to copy the heart. 1 is dark. 0 is light.'); this.draw();
    },
    fit() { const cv = $('cv'), r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round((r.width || 240) * d); cv.height = cv.width; },
    cell(e) { const r = $('cv').getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8); return x >= 0 && x < 8 && y >= 0 && y < 8 ? { x, y } : null; },
    set(c) { if (this.g[c.y][c.x] === this.paint) return; this.g[c.y][c.x] = this.paint; sound.click(); this.draw(); this.check(); },
    draw() {
      const cv = $('cv'); if (!cv || !$('bytes')) return; const g = cv.getContext('2d'), n = cv.width, k = n / 8; g.clearRect(0, 0, n, n);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = this.g[y][x]; g.fillStyle = v ? '#14202b' : '#fbf8f1'; g.fillRect(x * k, y * k, k, k); }
      g.strokeStyle = 'rgba(20,32,43,.16)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 8; i++) { g.moveTo(i * k, 0); g.lineTo(i * k, n); g.moveTo(0, i * k); g.lineTo(n, i * k); } g.stroke();
      if (this.digits) { g.font = `700 ${k * 0.46}px ui-monospace, Menlo, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = this.g[y][x]; g.fillStyle = v ? '#f4efe6' : '#bdb39d'; g.fillText(v, (x + 0.5) * k, (y + 0.54) * k); } }
      const m = gridMatch(this.g, HEART); $('bytes').innerHTML = this.g.map(r => r.join('')).join('<br>'); $('bytes').classList.toggle('off', !this.digits);
      $('st').innerHTML = this.done ? '<b>64 bits = 8 bytes</b>. One byte for every row.' : `<b>${m} of 64</b> squares are right`;
    },
    check() { const m = gridMatch(this.g, HEART); if (this.done || m < 64) return; this.done = true; this.paint = null; this.digits = true; this.draw(); caption('A heart is 64 switches', 'Eight rows, eight bytes. Nothing else is stored.'); showNext(); },
    clear() { pushUndo(this.g.map(r => r.slice())); this.g = Array.from({ length: 8 }, () => Array(8).fill(0)); this.done = false; this.draw(); sound.off(); },
    undo(snap) { this.g = snap; this.done = false; $('nextBtn').classList.remove('show', 'pulse'); this.draw(); },
    toggleShow() { this.digits = !this.digits; this.draw(); },
    hint() {
      if (this.done) return { text: 'The heart is done. Press Next.' };
      const wrong = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (this.g[y][x] !== HEART[y][x]) wrong.push([x, y]);
      const row = wrong[0][1] + 1, w = wrong.filter(q => q[1] === row - 1);
      return { text: `Copy the little heart on the right.\nA 1 is a dark square, a 0 is a light one.\nStart at row ${row}: ${w.length} square${w.length > 1 ? 's' : ''} to change. You can drag across squares to paint.`, show: () => { const cv = $('cv'), k = cv.width / 8; this.flashRow = row - 1; const g = cv.getContext('2d'); g.strokeStyle = '#e4572e'; g.lineWidth = 4; g.strokeRect(2, (row - 1) * k + 2, cv.width - 4, k - 4); wait(1800, () => this.draw()); }, showLabel: 'Which row?', doit: () => { pushUndo(this.g.map(r => r.slice())); const [x, y] = wrong[0]; this.g[y][x] = HEART[y][x]; sound.click(); this.draw(); this.check(); }, doLabel: 'Fix one square' };
    },
  },

  { // 4. more pixels, more shades, more numbers
    name: 'size', tools: [],
    enter() {
      this.sizes = [4, 8, 16, 32, 64, 128]; this.phase = 0; this.done = false;
      box.innerHTML = `<canvas class="px sq" id="cv" aria-label="The sunset picture drawn with the chosen number of pixels"></canvas>
        <label class="ctl"><span class="lab">Pixels <b id="pxv">4 × 4</b></span><input id="pxr" type="range" min="0" max="5" value="0" aria-label="Pixels across"></label>
        <label class="ctl"><span class="lab">Shades <b id="bv">256</b></span><input id="bits" type="range" min="1" max="8" value="8" aria-label="Bits per colour"></label>
        <p class="stat" id="st" style="--l:3"></p>`;
      $('cv').style.setProperty('--rsv', '196px');
      $('pxr').addEventListener('input', () => { S.lastAct = performance.now(); this.draw(); this.check(); }); $('bits').addEventListener('input', () => { S.lastAct = performance.now(); this.draw(); this.check(); });
      caption('More pixels, sharper picture', 'Drag Pixels to the right. Use the slider under the picture.'); this.draw();
    },
    n() { return this.sizes[+$('pxr').value]; }, bits() { return +$('bits').value; },
    draw() {
      const n = this.n(), b = this.bits(); putPixels($('cv'), sampleSunset(n, b), n); paintRange($('pxr')); paintRange($('bits'));
      $('pxv').textContent = `${n} × ${n}`; $('bv').textContent = commas(2 ** b);
      $('st').innerHTML = `${commas(n * n)} pixels × 3 colours × ${b} ${b === 1 ? 'bit' : 'bits'}<br>= <b>${fmtBytes(rawSize(n, b))}</b>` + (n >= 64 && b === 8 ? `<br>A phone photo: 12 million pixels = <b>36 MB</b>` : '');
    },
    check() {
      if (this.done) return;
      if (this.phase === 0 && this.n() >= 32) { this.phase = 1; sound.step(); caption('Now try fewer shades', 'Drag Shades down to 2. Colours get blotchy but the file shrinks.'); }
      else if (this.phase === 1 && this.bits() <= 2) { this.done = true; caption('Detail costs numbers', 'More pixels or more shades mean more bytes. Everything has a price.'); showNext(); }
    },
    hint() {
      if (this.done) return { text: 'Sharper pictures cost more numbers. Press Next.' };
      if (this.phase === 0) return { text: 'Drag the Pixels slider to the right.\nWith 4 × 4 you only get 16 squares. With 32 × 32 you get 1,024, and you can see the house and the sun.', show: () => hot($('pxr').parentElement), showLabel: 'Which slider?', doit: () => { const a = +$('pxr').value; tween(0.8, e => { $('pxr').value = Math.round(a + (3 - a) * e); this.draw(); }, () => this.check()); }, doLabel: 'Set 32 × 32' };
      return { text: 'Drag Shades down to 2.\n2 bits means only 4 shades of each colour. The picture turns blotchy, but each pixel needs fewer bits.', show: () => hot($('bits').parentElement), showLabel: 'Which slider?', doit: () => { const a = +$('bits').value; tween(0.8, e => { $('bits').value = Math.round(a + (2 - a) * e); this.draw(); }, () => this.check()); }, doLabel: 'Set 2 bits' };
    },
  },

  { // 5. compression: throw away what the eye will not miss
    name: 'squash', tools: ['lostBtn'],
    enter() {
      this.n = 64; this.gray = sunsetGray(64); this.done = false; this.lost = false;
      box.innerHTML = `<div class="pair"><div><canvas class="px" id="a"></canvas><span class="cap">Original</span></div><div><canvas class="px" id="b"></canvas><span class="cap" id="bc">After squashing</span></div></div>
        <label class="ctl"><span class="lab">Throw away <b id="tv">0%</b></span><input id="th" type="range" min="0" max="99" value="0" aria-label="How much detail to throw away"></label>
        <p class="stat" id="st" style="--l:3"></p>`;
      const a = $('a'), d = new Uint8ClampedArray(64 * 64 * 4); this.gray.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }); putPixels(a, d, 64);
      $('th').addEventListener('input', () => { S.lastAct = performance.now(); this.draw(); }); this.draw();
      caption('Now make it smaller', 'Throw away detail your eyes barely notice. Drag the slider right.');
    },
    draw() {
      const t = +$('th').value, r = jpegLike(this.gray, this.n, t), d = new Uint8ClampedArray(64 * 64 * 4);
      r.out.forEach((v, i) => { const x = this.lost ? clamp(128 + (v - this.gray[i]) * 4, 0, 255) : v; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = x; d[i * 4 + 3] = 255; });
      putPixels($('b'), d, 64); paintRange($('th')); $('tv').textContent = t + '%'; this.saved = r.saved; $('bc').textContent = this.lost ? 'What was lost (×4)' : 'After squashing';
      $('st').innerHTML = `Numbers kept: <b>${commas(r.kept)}</b> of ${commas(r.total)}<br><b>${Math.round(r.saved * 100)}% smaller</b>` + (t >= 97 ? '<br>The blocks start to show' : '');
      if (!this.done && r.saved >= 0.8) { this.done = true; sound.step(); caption('80% smaller, and it still looks right', 'This is how JPEG works: it keeps the big shapes and drops fine detail.'); showNext(); }
    },
    toggleLost() { this.lost = !this.lost; this.draw(); },
    hint() {
      if (this.done) return { text: 'JPEG keeps the big shapes and throws away fine detail your eyes barely notice.\nGo further: past 95% you will see 8 × 8 blocks. Then press Next.' };
      return { text: 'Drag the Throw away slider to the right.\nWatch the right picture: it still looks like the left one, but fewer numbers are kept.\nAround 80% smaller is where it starts to get interesting.', show: () => hot($('th').parentElement), showLabel: 'Which slider?', doit: () => { const a = +$('th').value; tween(1, e => { $('th').value = Math.round(a + (88 - a) * e); this.draw(); }); }, doLabel: 'Slide it for me' };
    },
  },

  { // 6. a video is a flipbook
    name: 'video', tools: ['changeBtn', 'playBtn'],
    enter() {
      this.f = 0; this.playing = true; this.acc = 0; this.diff = false; this.seen = new Set(); this.done = false;
      box.innerHTML = `<canvas class="px sq" id="cv" aria-label="A small animation of a bouncing ball"></canvas>
        <label class="ctl"><span class="lab">Frame <b id="fv">1</b></span><input id="fr" type="range" min="0" max="${FRAMES - 1}" value="0" aria-label="Frame number"></label>
        <label class="ctl"><span class="lab">Speed <b id="sv">6</b>/sec</span><input id="fps" type="range" min="1" max="30" value="6" aria-label="Frames per second"></label>
        <p class="stat" id="st" style="--l:4"></p>`;
      $('cv').style.setProperty('--rsv', '250px'); $('fr').addEventListener('input', () => { S.lastAct = performance.now(); this.playing = false; this.f = +$('fr').value; this.setPlayLabel(); this.draw(); }); $('fps').addEventListener('input', () => { S.lastAct = performance.now(); this.draw(); });
      caption('A video is a flipbook', 'Many pictures, shown one after another. Each one is a frame.'); this.setPlayLabel(); this.draw();
    },
    fps() { return +$('fps').value; },
    setPlayLabel() { $('playBtn').firstElementChild.textContent = this.playing ? 'Pause' : 'Play'; },
    frame(dt) { if (!this.playing) return; this.acc += dt * this.fps(); while (this.acc >= 1) { this.acc -= 1; this.f = (this.f + 1) % FRAMES; this.draw(); } },
    draw() {
      const f = this.f, cur = videoFrame(f), prev = videoFrame((f + FRAMES - 1) % FRAMES), n = 32, changed = changedPixels(cur, prev), out = new Uint8ClampedArray(cur);
      if (this.diff) for (let i = 0; i < cur.length; i += 4) if (cur[i] === prev[i] && cur[i + 1] === prev[i + 1] && cur[i + 2] === prev[i + 2]) { out[i] = 238; out[i + 1] = 232; out[i + 2] = 218; }
      putPixels($('cv'), out, n); $('fr').value = f; paintRange($('fr')); paintRange($('fps')); $('fv').textContent = f + 1; $('sv').textContent = this.fps();
      const per = n * n * 3;
      $('st').innerHTML = `One frame: ${n} × ${n} × 3 = <b>${commas(per)}</b><br>At ${this.fps()}/sec: <b>${fmtBytes(per * this.fps())}</b> every second<br>HD at 60/sec: <b>${fmtBytes(1920 * 1080 * 3 * 60)}</b> every second` + (this.diff ? `<br>Changed: <b>${changed}</b> of ${commas(n * n)} pixels` : '');
      if (this.diff && !this.done) { this.seen.add(f); if (this.seen.size >= 4) { this.done = true; caption('Store only what changed', 'Most pixels repeat. Video files skip them. That is how an hour of film fits on a phone.'); showNext(); } }
    },
    toggleChange() { this.diff = !this.diff; $('changeBtn').setAttribute('aria-pressed', this.diff); this.seen.clear(); if (this.diff) caption('Only the coloured pixels changed', 'Watch the frames. Everything pale is the same as before.'); this.draw(); },
    hint() {
      if (this.done) return { text: 'Video compression mostly stores what changed. Press Next.' };
      if (!this.diff) return { text: 'Press "Show only changes".\nPixels that are the same as the last frame turn pale. Only the ball and its path are coloured.', show: () => flash('changeBtn'), showLabel: 'Point at it', doit: () => { $('changeBtn').click(); }, doLabel: 'Turn it on' };
      return { text: 'Now watch several frames: let it play, or drag the Frame slider.\nOnly a few pixels change each time, so a video only needs to store those.', show: () => hot($('fr').parentElement), showLabel: 'Which slider?', doit: () => { this.playing = true; this.setPlayLabel(); }, doLabel: 'Play it' };
    },
  },

  { // 7. your own picture
    name: 'photo', tools: ['photoBtn'],
    enter() {
      this.sizes = [8, 16, 32, 64]; this.img = null; this.sel = null; this.picked = new Set(); this.done = false; this.data = null;
      box.innerHTML = `<div class="wrap" id="wrap" style="position:relative"><canvas class="px sq" id="cv" aria-label="Your picture, as big pixels. Tap a pixel to read its numbers."></canvas><div id="selb" style="position:absolute;display:none;border:3px solid #e4572e;box-shadow:0 0 0 2px #fff;border-radius:3px;pointer-events:none"></div></div>
        <div class="insp" id="insp"><span class="none">Tap any pixel to read its numbers</span></div>
        <label class="ctl"><span class="lab">Pixels <b id="pxv">16 × 16</b></span><input id="pxr" type="range" min="0" max="3" value="1" aria-label="Pixels across"></label>`;
      $('cv').style.setProperty('--rsv', '196px'); $('pxr').addEventListener('input', () => { this.sel = null; this.draw(); });
      $('cv').addEventListener('pointerdown', e => { const r = $('cv').getBoundingClientRect(), n = this.n(), x = clamp(Math.floor(((e.clientX - r.left) / r.width) * n), 0, n - 1), y = clamp(Math.floor(((e.clientY - r.top) / r.height) * n), 0, n - 1); this.pick(x, y); });
      caption('Every pixel is three bytes', 'Tap any pixel to read its numbers. Or press My photo to use your own picture.'); this.draw();
    },
    n() { return this.sizes[+$('pxr').value]; },
    draw() {
      const n = this.n(); let d;
      if (this.img) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), s = Math.min(this.img.width, this.img.height); g.imageSmoothingQuality = 'high'; g.drawImage(this.img, (this.img.width - s) / 2, (this.img.height - s) / 2, s, s, 0, 0, n, n); d = g.getImageData(0, 0, n, n).data; } else d = sampleSunset(n);
      this.data = d; putPixels($('cv'), new Uint8ClampedArray(d), n); paintRange($('pxr')); $('pxv').textContent = `${n} × ${n}`; this.showSel();
    },
    pick(x, y) { this.sel = { x, y }; this.picked.add(x + ',' + y); sound.click(); this.showSel(); if (!this.done && this.picked.size >= 3) { this.done = true; caption('You can read any pixel', 'Three bytes each. A photo is only a very long list of them.'); showNext('Finish'); } },
    showSel() {
      const b = $('selb'); if (!b) return; const n = this.n(); if (!this.sel) { b.style.display = 'none'; $('insp').innerHTML = '<span class="none">Tap any pixel to read its numbers</span>'; return; }
      const { x, y } = this.sel, o = (y * n + x) * 4, c = [this.data[o], this.data[o + 1], this.data[o + 2]];
      Object.assign(b.style, { display: 'block', left: (x / n) * 100 + '%', top: (y / n) * 100 + '%', width: 100 / n + '%', height: 100 / n + '%' });
      $('insp').innerHTML = `<div class="shade" style="background:${rgb(c)}"></div><div class="nums"><b style="color:#e0402a">R</b> ${String(c[0]).padStart(3, ' ')}  ${bitString(c[0])}<br><b style="color:#2a9d4a">G</b> ${String(c[1]).padStart(3, ' ')}  ${bitString(c[1])}<br><b style="color:#2f6fe0">B</b> ${String(c[2]).padStart(3, ' ')}  ${bitString(c[2])}</div><div class="nums" style="margin-left:auto"><b>#${c.map(hex2).join('')}</b><br>pixel ${x + 1}, ${y + 1}</div>`;
    },
    loadFile(file) { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => { this.img = im; this.sel = null; this.draw(); caption('That is your picture as numbers', 'Nothing left your phone. Tap pixels to read them.'); sound.step(); }; im.onerror = () => caption('That file would not open', 'Try a normal photo (JPG or PNG).'); im.src = url; },
    hint() {
      if (this.done) return { text: 'That is it. A photo is a long list of bytes. Press Finish.' };
      return { text: 'Tap a pixel in the picture.\nBelow it you see its red, green and blue as numbers (0 to 255) and as eight switches each.\nTap three different pixels.', show: () => hot($('cv')), showLabel: 'Where?', doit: () => { const n = this.n(); this.pick(Math.floor(Math.random() * n), Math.floor(Math.random() * n)); }, doLabel: 'Pick one for me' };
    },
  },
];
const sc = () => scenes[S.i];

// ---- moving between scenes ----------------------------------------------------------------------------------------------
function go(i) {
  if (S.busy) return; S.busy = true; S.tw = []; S.undo = []; S.i = i; S.time = 0; S.lastAct = performance.now(); closeHint();
  const s = scenes[i]; box.innerHTML = ''; box.removeAttribute('style'); $('nextBtn').classList.remove('show', 'pulse');
  for (const id of TOOLS) $(id).style.display = s.tools.includes(id) ? 'inline-flex' : 'none';
  $('showBtn').setAttribute('aria-pressed', 'false'); $('lostBtn').setAttribute('aria-pressed', 'false'); $('changeBtn').setAttribute('aria-pressed', 'false');
  [...$('dots').children].forEach((d, k) => { d.classList.toggle('on', k === i); d.classList.toggle('done', k < i); });
  s.enter(); $('showBtn').setAttribute('aria-pressed', s.digits ? 'true' : 'false'); S.busy = false;
}
$('dots').innerHTML = '<i></i>'.repeat(scenes.length);
$('nextBtn').onclick = () => { sound.start(); sound.swish(); if (S.i < scenes.length - 1) go(S.i + 1); else { $('end').hidden = false; $('end').classList.remove('gone'); } };
$('againBtn').onclick = () => { sound.start(); sound.tap(); $('end').hidden = true; go(0); };
$('lastBtn').onclick = () => { sound.tap(); $('end').hidden = true; };
$('startBtn').onclick = () => { sound.start(); sound.swish(); $('start').classList.add('gone'); setTimeout(() => { $('start').hidden = true; }, 600); go(0); };

// ---- the buttons in the tool row -------------------------------------------------------------------------------------------
$('clearBtn').onclick = () => { sound.start(); const s = sc(); if (s.name === 'bits') { s.bits.fill(0); sound.off(); s.render(); } else if (s.clear) s.clear(); };
$('showBtn').onclick = () => { sound.tap(); sc().toggleShow(); $('showBtn').setAttribute('aria-pressed', sc().digits); };
$('lostBtn').onclick = () => { sound.tap(); sc().toggleLost(); $('lostBtn').setAttribute('aria-pressed', sc().lost); };
$('changeBtn').onclick = () => { sound.tap(); sc().toggleChange(); };
$('playBtn').onclick = () => { sound.tap(); const s = sc(); s.playing = !s.playing; s.setPlayLabel(); };
$('undoBtn').onclick = () => { sound.start(); const u = S.undo.pop(); if (u && sc().undo) { sc().undo(u); sound.tap(); } };
$('photoBtn').onclick = () => { sound.start(); $('photoIn').click(); };
$('photoIn').onchange = e => { const f = e.target.files && e.target.files[0]; if (f) sc().loadFile(f); e.target.value = ''; };
const muteIcon = () => { $('muteBtn').innerHTML = sound.muted ? '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'; }; muteIcon();
$('muteBtn').onclick = () => { sound.start(); sound.toggle(); muteIcon(); sound.tap(); };

// ---- the Hint button --------------------------------------------------------------------------------------------------------
const hintBtn = $('hintBtn'), hintCard = $('hintCard');
function openHint() {
  const s = sc(); if (!s) return; const h = s.hint(); $('hintText').textContent = h.text; live(h.text);
  $('hintShow').style.display = h.show ? 'inline-flex' : 'none'; $('hintShow').firstElementChild.textContent = h.showLabel || 'Show me';
  $('hintDo').style.display = h.doit ? 'inline-flex' : 'none'; $('hintDo').firstElementChild.textContent = h.doLabel || 'Do it for me';
  hintCard.hidden = false; hintBtn.setAttribute('aria-expanded', 'true'); hintBtn.classList.remove('nudge'); S.curHint = h;
}
function closeHint() { hintCard.hidden = true; hintBtn.setAttribute('aria-expanded', 'false'); }
hintBtn.onclick = () => { sound.start(); sound.tap(); hintCard.hidden ? openHint() : closeHint(); };
$('hintClose').onclick = () => { sound.tap(); closeHint(); };
$('hintShow').onclick = () => { const h = S.curHint; closeHint(); sound.tap(); h && h.show && h.show(); };
$('hintDo').onclick = () => { const h = S.curHint; closeHint(); sound.tap(); h && h.doit && h.doit(); };
addEventListener('pointerdown', () => { S.lastAct = performance.now(); hintBtn.classList.remove('nudge'); }, true);
addEventListener('keydown', e => { S.lastAct = performance.now(); if (e.key === 'Escape') closeHint(); }, true);

// ---- the loop ---------------------------------------------------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; const s = sc(); if (!s) return;
  S.time += dt; stepTweens(dt); if (s.frame) s.frame(dt);
  $('undoBtn').disabled = !S.undo.length;
  if (hintCard.hidden && now - S.lastAct > 18000 && !$('nextBtn').classList.contains('show')) hintBtn.classList.add('nudge');
}
requestAnimationFrame(frame);
addEventListener('resize', () => { const s = sc(); if (s && s.fit && $('cv')) { s.fit(); s.draw(); } });

const params = new URLSearchParams(location.search);
if (params.has('skip')) { $('start').hidden = true; go(Math.min(Math.max(+params.get('scene') || 0, 0), scenes.length - 1)); }
window.__px = { go, S, scenes, sc };
