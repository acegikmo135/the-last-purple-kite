// main.js - six short steps. Light, map-like look. Drag the dots on the map; the sheet below says what to do.
import { dist, clamp, circleCross, dop, fuzz, misfit, relativity, EARTH_R, ORBIT_R, polar, visibleSats, orbitError } from './lib.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id), cv = $('cv'), g = cv.getContext('2d');
const BLUE = '#2563eb', INK = '#111418', MUTE = '#9aa1ab', LINE = '#e3e5e8';
const UNIT_M = 100;                                  // on the city map, 1 unit = 100 metres
const US = u => (u * UNIT_M) / 299.792458;          // units -> microseconds of light travel
let W = 0, H = 0, view = { s: 1, ox: 0, oy: 0 }, now = 0;
const S = { i: -1, done: [], tipOpen: false, dragging: null };

// ---- layout: a square 0..100 city, or the orbit picture ---------------------------------------------------------------
function layout() {
  const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
  if (S.i === 3) { const s = (Math.min(W, H) * 0.47) / (ORBIT_R * 1.04); view = { s, ox: W / 2, oy: H / 2 }; }
  else { const s = Math.min(W, H) * 0.94 / 100; view = { s, ox: W / 2 - 50 * s, oy: H / 2 - 50 * s }; }
}
const P = p => ({ x: view.ox + p.x * view.s, y: view.oy + p.y * view.s });                 // city world -> screen
const Q = (px, py) => ({ x: (px - view.ox) / view.s, y: (py - view.oy) / view.s });        // screen -> city world
const O = p => ({ x: view.ox + p.x * view.s, y: view.oy - p.y * view.s });                 // orbit world (km, y up) -> screen
const pt = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

// ---- drawing helpers -------------------------------------------------------------------------------------------------
function city() {
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const a = P({ x: 0, y: 0 }), b = P({ x: 100, y: 100 }); g.fillStyle = '#fafafa'; g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  g.strokeStyle = LINE; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 100; i += 10) { const p = P({ x: i, y: 0 }), q = P({ x: i, y: 100 }), r = P({ x: 0, y: i }), t = P({ x: 100, y: i }); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.moveTo(r.x, r.y); g.lineTo(t.x, t.y); } g.stroke();
  g.strokeStyle = '#cfd3d8'; g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  g.fillStyle = MUTE; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const sc = P({ x: 4, y: 98 }), e = P({ x: 14, y: 98 });
  g.strokeStyle = MUTE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sc.x, sc.y); g.lineTo(e.x, e.y); g.stroke(); g.fillText('1 km', e.x + 6, e.y + 4);
}
function dot(p, r, fill, stroke, w = 2) { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } }
function label(t, p, dx = 10, dy = -10, col = INK, size = 12.5, weight = 650) { g.fillStyle = col; g.font = `${weight} ${size}px system-ui, sans-serif`; g.textAlign = 'left'; g.fillText(t, p.x + dx, p.y + dy); }
function ring(c, r, col = BLUE, w = 2, dash = null, alpha = 1) { const p = P(c); g.save(); g.globalAlpha = alpha; g.strokeStyle = col; g.lineWidth = w; if (dash) g.setLineDash(dash); g.beginPath(); g.arc(p.x, p.y, r * view.s, 0, 7); g.stroke(); g.restore(); }
function tower(c, name, active = true) { const p = P(c); g.fillStyle = active ? INK : MUTE; g.beginPath(); g.moveTo(p.x, p.y - 12); g.lineTo(p.x + 9, p.y + 8); g.lineTo(p.x - 9, p.y + 8); g.closePath(); g.fill(); label(name, p, 12, 4, INK, 13, 700); }
const fmt = (v, d = 1) => v.toFixed(d);

// ---- the six steps -------------------------------------------------------------------------------------------------------
const st = {};
const steps = [
  { // 1. one ping, one circle
    title: 'A ping tells you how far, not which way',
    text: 'A lighthouse sends a ping. Your phone hears it a moment later. Press Send a ping, then drag the pin around the ring.',
    ctl: '<button class="opt" id="pingBtn">Send a ping</button>',
    enter() { Object.assign(st, { L: { x: 40, y: 40 }, T: { x: 61, y: 61 }, r: -1, arrived: false, pin: { x: 55, y: 40 }, pins: [], drag: false }); st.r0 = dist(st.L, st.T); $('pingBtn').onclick = () => { if (st.r >= 0 && st.r < st.r0) return; st.r = 0; st.arrived = false; st.pins = []; sound.ping(); }; },
    tip: () => !st.arrived ? 'Press Send a ping and wait for the ring to reach you.' : st.pins.length < 3 ? 'Drag the pin to a new spot on the ring and let go. Three different spots.' : 'Every spot on the ring fits what the phone heard.',
    status: () => st.arrived ? `Heard after <b>${fmt(US(st.r0))} µs</b>. Light covers 300 m every µs, so you are <b>${fmt(st.r0 * UNIT_M / 1000)} km</b> away.` + ` Spots tried: <b>${st.pins.length}</b> of 3.` : 'Waiting for the ping.',
    frame(dt) { if (st.r >= 0 && !st.arrived) { st.r += dt * 38; if (st.r >= st.r0) { st.r = st.r0; st.arrived = true; sound.echo(); } } },
    draw() {
      city(); if (st.r >= 0 && !st.arrived) ring(st.L, st.r, BLUE, 2, null, 0.5);
      if (st.arrived) { ring(st.L, st.r0, BLUE, 2.5); st.pins.forEach(a => dot(P({ x: st.L.x + Math.cos(a) * st.r0, y: st.L.y + Math.sin(a) * st.r0 }), 4, BLUE)); const pp = P(st.pin); dot(pp, 11, '#fff', BLUE, 3); dot(pp, 3.5, BLUE); label('pin', pp, 15, 4, BLUE); }
      tower(st.L, 'Lighthouse', true);
    },
    down(p) { if (!st.arrived) return null; const w = Q(p.x, p.y); return dist(w, st.pin) < 16 / view.s * 1 + 3 ? 'pin' : null; },
    move(k, w) { const a = Math.atan2(w.y - st.L.y, w.x - st.L.x), d = dist(w, st.L); st.pin = Math.abs(d - st.r0) < 9 ? { x: st.L.x + Math.cos(a) * st.r0, y: st.L.y + Math.sin(a) * st.r0 } : w; },
    up() { const d = dist(st.pin, st.L); if (Math.abs(d - st.r0) < 0.8) { const a = Math.atan2(st.pin.y - st.L.y, st.pin.x - st.L.x); if (st.pins.every(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.6)) { st.pins.push(a); sound.snap(); if (st.pins.length >= 3) finish(); } } },
    isDone: () => st.pins.length >= 3,
  },

  { // 2. two circles, three circles, and the shape of the towers matters
    title: 'Three circles pin you down',
    text: 'Add towers one at a time. Then drag them: the fuzzy cloud shows how sure the phone is. Make it small.',
    ctl: '<button class="opt" id="addBtn">Add a tower</button>',
    enter() {
      Object.assign(st, { T: { x: 50, y: 62 }, tw: [{ x: 18, y: 20 }, { x: 30, y: 12 }, { x: 42, y: 22 }], n: 1, sigma: 1.5, cloud: [] });
      $('addBtn').onclick = () => { if (st.n < 3) { st.n++; sound.ping(520 + st.n * 90); this.refresh(); } if (st.n >= 3) $('addBtn').disabled = true; };
      this.refresh();
    },
    refresh() { const s = st.tw.slice(0, st.n); st.cloud = st.n === 3 ? fuzz(s, st.T, st.sigma, 70, 11) : []; st.dop = st.n === 3 ? dop(s, st.T) : Infinity; },
    tip: () => st.n < 3 ? 'Press Add a tower. With two circles there are two possible places.' : st.dop > 1.6 ? 'The towers are all on one side. Drag them apart, around you.' : 'Spread out around you: the circles cross at a clean angle.',
    status: () => st.n === 1 ? 'One tower: you could be anywhere on the circle.' : st.n === 2 ? 'Two towers: only <b>two</b> places fit. Which one is you?' : `Fuzziness: <b>±${Math.round(st.dop * st.sigma * UNIT_M)} m</b>. Aim for under 250 m.`,
    draw() {
      city(); const s = st.tw.slice(0, st.n);
      s.forEach((t, i) => ring(t, dist(t, st.T), BLUE, 2, null, 0.85));
      if (st.n === 2) circleCross(s[0], dist(s[0], st.T), s[1], dist(s[1], st.T)).forEach(q => { const p = P(q); dot(p, 8, '#fff', BLUE, 2.5); label('me?', p, 12, 4, BLUE); });
      if (st.n === 3) { st.cloud.forEach(c => dot(P(c), 2.4, 'rgba(37,99,235,.55)')); const p = P(st.T); dot(p, 6, BLUE, '#fff', 2); label('You', p, 12, 4, BLUE); }
      s.forEach((t, i) => tower(t, 'ABC'[i]));
    },
    down(p) { const w = Q(p.x, p.y); let k = -1, best = 26 / view.s; st.tw.slice(0, st.n).forEach((t, i) => { const d = dist(t, w); if (d < best) { best = d; k = i; } }); return k < 0 ? null : k; },
    move(k, w) { st.tw[k] = { x: clamp(w.x, 3, 97), y: clamp(w.y, 3, 97) }; if (dist(st.tw[k], st.T) < 6) { const a = Math.atan2(st.tw[k].y - st.T.y, st.tw[k].x - st.T.x); st.tw[k] = { x: st.T.x + Math.cos(a) * 6, y: st.T.y + Math.sin(a) * 6 }; } this.refresh(); },
    up() { if (this.isDone()) finish(); },
    isDone: () => st.n === 3 && st.dop <= 1.6,
  },

  { // 3. the clock problem
    title: 'The phone clock is wrong',
    text: 'A phone clock is cheap, so every distance comes out too long by the same amount. Turn the clock knob until the three circles meet.',
    ctl: '<label class="rng"><span class="lab">Clock error <b id="cv3">0.0 µs</b></span><input id="clk" type="range" min="0" max="24" step="0.1" value="0" aria-label="Correct the phone clock"></label>',
    enter() {
      Object.assign(st, { sats: [{ x: 22, y: 24 }, { x: 80, y: 30 }, { x: 48, y: 84 }], T: { x: 52, y: 52 }, bTrue: 12, u: 0 }); st.d = st.sats.map(s => dist(s, st.T));
      const r = $('clk'); r.oninput = () => { st.u = +r.value; $('cv3').textContent = fmt(US(st.u)) + ' µs'; r.style.setProperty('--p', (st.u / 24) * 100 + '%'); if (this.isDone()) finish(); sound.tick(500 + st.u * 20); }; r.dispatchEvent(new Event('input'));
    },
    radii: () => st.d.map(d => Math.max(0, d + st.bTrue - st.u)),
    tip: () => steps[2].isDone() ? 'They meet at one point. That is you.' : 'Every circle is too big by the same amount. Shrink them together.',
    status: () => steps[2].isDone() ? `They meet! The clock was fast by <b>${fmt(US(st.bTrue))} µs</b>. That is 1.2 km of error.` : `Gap between the circles: <b>${Math.round(misfit(st.sats, steps[2].radii()) * UNIT_M)} m</b>. Smaller is better.`,
    draw() {
      city(); const r = steps[2].radii(); st.sats.forEach((s, i) => ring(s, r[i], BLUE, 2, null, 0.85));
      if (steps[2].isDone()) { const p = P(st.T); dot(p, 14, 'rgba(37,99,235,.18)'); dot(p, 6, BLUE, '#fff', 2); label('You', p, 12, 4, BLUE); }
      st.sats.forEach((s, i) => tower(s, 'ABC'[i]));
    },
    isDone: () => Math.abs(st.u - st.bTrue) < 0.6,
  },

  { // 4. now with real satellites
    title: 'Now do it from space',
    text: 'The towers are satellites 20,000 km up, moving fast. Drag them along the orbit, or drag yourself, to get the smallest error.',
    ctl: '',
    enter() { Object.assign(st, { sats: [62, 76, 90, 104, 118], rec: 90, res: null }); this.refresh(); },
    refresh() { st.res = orbitError(st.rec, st.sats); },
    tip: () => st.res.n < 3 ? 'You need at least three satellites above your horizon.' : st.res.err > 10 ? 'Bunched satellites give a bad fix. Spread them across your sky.' : 'Spread across the sky: each one adds a different direction.',
    status: () => st.res.n < 3 ? 'Only <b>' + st.res.n + '</b> in view. Not enough for a fix.' : `<b>${st.res.n}</b> satellites in view. Position error about <b>±${Math.round(st.res.err)} m</b>. Aim for under 10 m.`,
    draw() {
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); const c = O({ x: 0, y: 0 });
      g.strokeStyle = '#cfd3d8'; g.setLineDash([4, 6]); g.lineWidth = 1; g.beginPath(); g.arc(c.x, c.y, ORBIT_R * view.s, 0, 7); g.stroke(); g.setLineDash([]);
      dot(c, EARTH_R * view.s, '#eef1f5', '#c7ccd3', 1.5);
      const rec = polar(EARTH_R, st.rec), rp = O(rec), vis = visibleSats(rec, st.sats.map(d => polar(ORBIT_R, d)));
      st.sats.forEach(d => { const s = polar(ORBIT_R, d), p = O(s), seen = vis.includes(s) || vis.some(v => v.x === s.x && v.y === s.y); if (seen) { g.strokeStyle = 'rgba(37,99,235,.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(rp.x, rp.y); g.lineTo(p.x, p.y); g.stroke(); } g.fillStyle = seen ? INK : MUTE; g.fillRect(p.x - 7, p.y - 7, 14, 14); });
      dot(rp, 8, BLUE, '#fff', 2.5); label('You', rp, 12, -6, BLUE);
    },
    down(p) { let k = null, best = 28; st.sats.forEach((d, i) => { const q = O(polar(ORBIT_R, d)), dd = Math.hypot(q.x - p.x, q.y - p.y); if (dd < best) { best = dd; k = i; } }); const rq = O(polar(EARTH_R, st.rec)); if (Math.hypot(rq.x - p.x, rq.y - p.y) < 30) return 'rec'; return k; },
    move(k, w, p) { const a = Math.atan2(-(p.y - view.oy), p.x - view.ox) * 180 / Math.PI; if (k === 'rec') st.rec = a; else st.sats[k] = a; this.refresh(); },
    up() { if (this.isDone()) finish(); },
    isDone: () => st.res.n >= 3 && st.res.err <= 10,
  },

  { // 5. Einstein's tax (with a prediction first)
    title: 'Einstein is in your pocket',
    text: 'Satellite clocks tick a little differently from clocks on the ground. Guess first: if nobody corrected for that, how far off would your map be after one day?',
    ctl: '',
    enter() { Object.assign(st, { guess: null, fix: true, days: 0, rel: relativity() }); this.build(); },
    build() {
      const c = $('ctl'); c.innerHTML = '';
      if (st.guess === null) { [['1 metre', 0], ['100 metres', 1], ['10 kilometres', 2], ['1,000 km', 3]].forEach(([t, i]) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t; b.onclick = () => { st.guess = i; sound.snap(); this.build(); }; c.appendChild(b); }); }
      else { c.innerHTML = '<button class="opt" id="fixBtn" aria-pressed="true">Einstein correction: on</button><label class="rng"><span class="lab">Days <b id="dv">0.0</b></span><input id="dy" type="range" min="0" max="3" step="0.05" value="0" aria-label="Days passed"></label>';
        $('fixBtn').onclick = () => { st.fix = !st.fix; $('fixBtn').setAttribute('aria-pressed', st.fix); $('fixBtn').textContent = 'Einstein correction: ' + (st.fix ? 'on' : 'off'); sound.snap(); if (this.isDone()) finish(); };
        const r = $('dy'); r.oninput = () => { st.days = +r.value; $('dv').textContent = fmt(st.days); r.style.setProperty('--p', (st.days / 3) * 100 + '%'); sound.tick(400 + st.days * 200); if (this.isDone()) finish(); }; r.dispatchEvent(new Event('input')); }
    },
    tip: () => st.guess === null ? 'Pick the one that feels right. There is no penalty.' : st.fix ? 'Turn the correction off, then drag Days to 1 or more.' : 'Drag Days. Each day adds about 11 km of error.',
    status: () => { const r = st.rel; if (st.guess === null) return 'Speed makes the satellite clock slower. Weaker gravity makes it faster. Which wins?'; const km = st.fix ? 0 : r.driftKmPerDay * st.days; return (st.guess === 2 ? 'Right: about 10 km a day. ' : 'Surprise: about 10 km a day! ') + `Now off by <b>${km < 1 ? Math.round(km * 1000) + ' m' : fmt(km) + ' km'}</b>.`; },
    draw() {
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); const r = st.rel, pad = Math.min(W, 520) * 0.07, x0 = pad, bw = W - pad * 2, top = H * 0.07;
      g.fillStyle = INK; g.font = '650 13px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('Clock vs ground, µs per day', x0, top + 10);
      const rows = [['Moving fast', r.speed, '#6b7280'], ['Weaker gravity', r.gravity, BLUE], ['Net', r.net, INK]], sc = (bw * 0.46) / 46, zx = x0 + bw * 0.46 + 0.0;
      rows.forEach(([n, v, col], i) => { const y = top + 34 + i * 34, bx = v < 0 ? zx + v * sc : zx; g.fillStyle = col; g.fillRect(bx, y, Math.abs(v) * sc, 18); g.fillStyle = INK; g.font = '600 12.5px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(n, x0, y + 13); g.textAlign = v < 0 ? 'right' : 'left'; g.fillText((v > 0 ? '+' : '') + fmt(v) + '', v < 0 ? bx - 6 : bx + Math.abs(v) * sc + 6, y + 13); });
      g.strokeStyle = '#cfd3d8'; g.beginPath(); g.moveTo(zx, top + 28); g.lineTo(zx, top + 34 + 3 * 34 - 8); g.stroke();
      // the map: your true place and where your phone thinks you are
      const my = top + 34 + 3 * 34 + 20, mh = H - my - 14, mw = bw; if (mh < 40) return;
      g.fillStyle = '#fafafa'; g.fillRect(x0, my, mw, mh); g.strokeStyle = LINE; g.beginPath(); for (let i = 0; i <= 8; i++) { g.moveTo(x0 + (mw * i) / 8, my); g.lineTo(x0 + (mw * i) / 8, my + mh); } g.stroke(); g.strokeStyle = '#cfd3d8'; g.strokeRect(x0, my, mw, mh);
      const km = st.guess === null ? 0 : (st.fix ? 0 : r.driftKmPerDay * st.days), px = x0 + 14 + Math.min(1, km / 36) * (mw - 28), cy = my + mh / 2;
      g.setLineDash([3, 4]); g.strokeStyle = MUTE; g.beginPath(); g.moveTo(x0 + 14, cy); g.lineTo(px, cy); g.stroke(); g.setLineDash([]);
      dot({ x: x0 + 14, y: cy }, 8, '#fff', INK, 2); g.fillStyle = INK; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('you', x0 + 8, cy - 14);
      dot({ x: px, y: cy }, 8, BLUE, '#fff', 2); g.fillStyle = BLUE; g.textAlign = px > x0 + mw - 90 ? 'right' : 'left'; g.fillText('phone says', px + (px > x0 + mw - 90 ? 6 : 12), cy + 24); g.fillStyle = MUTE; g.textAlign = 'right'; g.fillText('map, 36 km wide', x0 + mw - 6, my + mh - 6);
    },
    isDone: () => st.guess !== null && !st.fix && st.days >= 1,
  },

  { // 6. the end
    title: 'Your phone does all this, many times a second',
    text: 'A ping gives a circle. Three circles give a place. A fourth signal fixes the clock. Spread-out satellites keep it sharp. And Einstein keeps it honest. Every map app is a small test of relativity.',
    ctl: '<button class="solid" id="againBtn">Play again</button>',
    enter() { $('againBtn').onclick = () => { sound.step(); go(0); }; },
    tip: () => '', status: () => '',
    frame() {},
    draw() { // a quiet loop of rings around three towers meeting at you
      city(); const T = { x: 52, y: 52 }, tw = [{ x: 20, y: 24 }, { x: 82, y: 32 }, { x: 46, y: 86 }]; const k = (now / 2.4) % 1;
      tw.forEach(t => { ring(t, dist(t, T) * Math.min(1, k * 1.4), BLUE, 2, null, 0.8); tower(t, '', true); }); if (k > 0.72) { const p = P(T); dot(p, 14 + 6 * Math.sin(now * 3), 'rgba(37,99,235,.15)'); dot(p, 6, BLUE, '#fff', 2); label('You', p, 12, 4, BLUE); }
    },
    isDone: () => true,
  },
];

// ---- plumbing ---------------------------------------------------------------------------------------------------------------
function finish() { if (S.done[S.i]) return; S.done[S.i] = true; sound.win(); $('next').disabled = false; $('next').textContent = S.i === steps.length - 1 ? 'Done' : 'Continue'; }
function go(i) {
  S.i = i; S.done[i] = false; S.tipOpen = false; const s = steps[i];
  $('step').textContent = `${i + 1} / ${steps.length}`; $('bar').firstElementChild.style.width = ((i + 1) / steps.length) * 100 + '%'; $('title').textContent = s.title; $('text').textContent = s.text; $('ctl').innerHTML = s.ctl; $('tip').textContent = '';
  $('back').hidden = i === 0; $('next').disabled = true; $('next').hidden = i === steps.length - 1; $('hintBtn').hidden = i === steps.length - 1;
  layout(); s.enter(); if (s.isDone()) { S.done[i] = true; $('next').disabled = false; }
}
let lastStatus = '';
function update() { const s = steps[S.i]; if (!s) return; const h = s.status(); if (h !== lastStatus) { lastStatus = h; $('status').innerHTML = h; } if (S.tipOpen) { const t = s.tip(); if ($('tip').textContent !== t) $('tip').textContent = t; } }
$('next').onclick = () => { sound.step(); if (S.i < steps.length - 1) go(S.i + 1); };
$('back').onclick = () => { sound.tick(); go(Math.max(0, S.i - 1)); };
$('hintBtn').onclick = () => { sound.tick(); S.tipOpen = !S.tipOpen; $('tip').textContent = S.tipOpen ? steps[S.i].tip() : ''; $('hintBtn').textContent = S.tipOpen ? 'Hide hint' : 'Hint'; };
const muteIcon = () => { $('mute').innerHTML = sound.muted ? '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'; }; muteIcon();
$('mute').onclick = () => { sound.start(); sound.toggle(); muteIcon(); sound.tick(); };
$('startBtn').onclick = () => { sound.start(); sound.step(); $('start').classList.add('gone'); setTimeout(() => { $('start').hidden = true; }, 500); go(0); };

cv.addEventListener('pointerdown', e => { const s = steps[S.i]; if (!s || !s.down) return; const p = pt(e), k = s.down(p); if (k === null || k === undefined) return; S.dragging = k; cv.setPointerCapture(e.pointerId); e.preventDefault(); });
cv.addEventListener('pointermove', e => { const s = steps[S.i]; if (S.dragging === null || !s) return; const p = pt(e); s.move(S.dragging, Q(p.x, p.y), p); });
const release = () => { const s = steps[S.i]; if (S.dragging === null || !s) return; S.dragging = null; s.up && s.up(); };
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
addEventListener('resize', () => { layout(); });

let last = performance.now(); document.querySelector('#hintBtn').textContent = 'Hint';
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; now = t / 1000; const s = steps[S.i]; if (!s) return; if (s.frame) s.frame(dt); g.clearRect(0, 0, W, H); s.draw(); update(); }
requestAnimationFrame(loop);
const params = new URLSearchParams(location.search);
if (params.has('skip')) { $('start').hidden = true; go(Math.min(Math.max(+params.get('scene') || 0, 0), steps.length - 1)); }
window.__gps = { go, S, st, steps, finish };
