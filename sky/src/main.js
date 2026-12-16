// main.js - eight short steps. Dark and cinematic: the whole screen is the sky, everything else floats on glass.
import { clamp, rad, EARTH, airmass, skyRGB, sunRGB, marsRGB, marsSun, scatterChance, wlToCss, hue, saturation } from './lib.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id), cv = $('sky'), g = cv.getContext('2d'), icv = $('inset'), ig = icv.getContext('2d');
const ctlEl = $('ctl'), statusEl = $('status');
let W = 0, H = 0, capB = 0, panelTop = 0, horizon = 0, ppd = 4, sunX = 0, desktop = false, now = 0;
const S = { i: -1, done: [], hintUntil: 0 };
const V = { sunEl: 62, mars: false, atm: { ...EARTH }, opts: {}, anim: null };       // what the sky currently shows
let st = {};                                                                           // state belonging to the current step
const rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
const STARS = Array.from({ length: 110 }, () => ({ x: rnd(), y: rnd() * 0.8, r: 0.4 + rnd() * 1.1, p: rnd() * 6 }));
const MOLS = Array.from({ length: 54 }, () => ({ x: rnd(), y: rnd() }));
const hueName = h => h < 18 || h >= 340 ? 'red' : h < 42 ? 'orange' : h < 68 ? 'yellow' : h < 85 ? 'lime' : h < 165 ? 'green' : h < 200 ? 'teal' : h < 255 ? 'blue' : h < 300 ? 'purple' : 'pink';
const waveName = l => l < 450 ? 'violet-blue' : l < 495 ? 'blue' : l < 570 ? 'green' : l < 590 ? 'yellow' : l < 620 ? 'orange' : 'red';

// ---- layout ---------------------------------------------------------------------------------------------------------------
function layout() {
  const d = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; desktop = W >= 900;
  cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
  const s = Math.round(icv.getBoundingClientRect().width) || 104; icv.width = s * d; icv.height = s * d; ig.setTransform(d, 0, 0, d, 0, 0);
  const pr = $('panel').getBoundingClientRect(); capB = $('cap').getBoundingClientRect().bottom; panelTop = pr.top;
  document.documentElement.style.setProperty('--ph', Math.round(pr.height) + 'px');
  horizon = desktop ? H - 96 : panelTop - 10; const top = desktop ? 90 : capB + 28; ppd = Math.max(2.6, (horizon - top) / 70); sunX = desktop ? W * 0.64 : W / 2; gridKey = '';
}
const area = () => desktop ? { x0: W * 0.42, x1: W - 48, y0: 96, y1: H - 56 } : { x0: 18, x1: W - 18, y0: capB + 8, y1: panelTop - 12 };

// ---- the sky: drawn small (64 x 80 cells) and scaled up, so it stays smooth and cheap ------------------------------------------
const GW = 64, GH = 80, off = document.createElement('canvas'); off.width = GW; off.height = GH; const og = off.getContext('2d'), img = og.createImageData(GW, GH);
let gridKey = '', zenith = [0, 0, 0];
function paintGrid() {
  const key = [V.sunEl.toFixed(1), V.mars, V.atm.n, V.atm.tau, V.atm.absorb, JSON.stringify(V.opts), horizon, ppd.toFixed(2), sunX, W].join();
  if (key === gridKey) return; gridKey = key;
  const es = rad(V.sunEl), ses = Math.sin(es), ces = Math.cos(es);
  for (let gy = 0; gy < GH; gy++) {
    const py = (gy + 0.5) / GH * H, el = clamp((horizon - py) / ppd, 0, 90), se = Math.sin(rad(el)), ce = Math.cos(rad(el));
    for (let gx = 0; gx < GW; gx++) {
      const az = rad(((gx + 0.5) / GW * W - sunX) / ppd), chi = Math.acos(clamp(se * ses + ce * ces * Math.cos(az), -1, 1)) * 180 / Math.PI;
      const c = V.mars ? marsRGB(el, chi, V.sunEl) : skyRGB(el, chi, V.sunEl, V.atm, V.opts), o = (gy * GW + gx) * 4;
      img.data[o] = Math.max(c[0], 4); img.data[o + 1] = Math.max(c[1], 7); img.data[o + 2] = Math.max(c[2], 17); img.data[o + 3] = 255;
      if (gy === 1 && gx === GW >> 1) zenith = c;
    }
  }
  og.putImageData(img, 0, 0);
}
const sunColour = () => (V.mars ? marsSun(V.sunEl) : sunRGB(V.sunEl, V.atm, V.opts).norm).map(v => Math.round(clamp(v, 0, 1) * 255));
function drawSky(withSun = true) {
  paintGrid(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(off, 0, 0, W, H);
  const lum = (zenith[0] + zenith[1] + zenith[2]) / 3, sa = clamp(1 - lum / 60, 0, 1);
  if (sa > 0.02) for (const s of STARS) { g.globalAlpha = sa * (0.55 + 0.45 * Math.sin(now * 1.4 + s.p)); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x * W, s.y * horizon, s.r, 0, 7); g.fill(); } g.globalAlpha = 1;
  if (withSun && V.sunEl > -3) {
    const x = sunX, y = horizon - V.sunEl * ppd, c = sunColour(), air = V.mars || V.atm.tau > 0.001, R = (air ? 13 : 4) * ppd;
    if (air) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${V.mars ? .25 : .38})`); gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`); g.fillStyle = gr; g.fillRect(x - R, y - R, 2 * R, 2 * R); g.restore(); }
    g.fillStyle = `rgb(${Math.min(255, c[0] + 30)},${Math.min(255, c[1] + 30)},${Math.min(255, c[2] + 30)})`; g.beginPath(); g.arc(x, y, V.mars ? 7 : 10, 0, 7); g.fill();
  }
  g.fillStyle = '#04060d'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, horizon - 2); for (let x = 0; x <= W; x += 8) g.lineTo(x, horizon - 4 - 7 * Math.sin(x * 0.013 + 1) - 4 * Math.sin(x * 0.041 + 2)); g.lineTo(W, H); g.closePath(); g.fill();
}
function labBg() { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#05070f'); gr.addColorStop(1, '#0e1832'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }

// ---- the little planet in the corner: how much air does the sun's light cross? ----------------------------------------------------
function drawInset() {
  const s = icv.width / Math.min(devicePixelRatio || 1, 2), r = s * 0.62, t = s * 0.17, ox = s * 0.2, oy = s * 0.5, cx = ox, cy = oy + r, R = r + t, e = Math.max(V.sunEl, 0.4), m = airmass(V.sunEl);
  ig.clearRect(0, 0, s, s); ig.fillStyle = V.mars ? 'rgba(220,150,90,.22)' : 'rgba(110,160,255,.22)'; ig.beginPath(); ig.arc(cx, cy, R, 0, 7); ig.fill();
  ig.fillStyle = V.mars ? '#5a3320' : '#102a55'; ig.beginPath(); ig.arc(cx, cy, r, 0, 7); ig.fill();
  ig.strokeStyle = 'rgba(255,255,255,.35)'; ig.lineWidth = 1.2; ig.setLineDash([3, 3]); ig.beginPath(); ig.moveTo(ox, oy); ig.lineTo(ox, oy - t); ig.stroke(); ig.setLineDash([]);
  if (V.sunEl > -1) { const b = Math.sin(rad(e)) * r, u = -b + Math.sqrt(b * b + R * R - r * r), c = sunColour(); ig.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ig.lineWidth = 3; ig.lineCap = 'round'; ig.beginPath(); ig.moveTo(ox, oy); ig.lineTo(ox + Math.cos(rad(e)) * u, oy - Math.sin(rad(e)) * u); ig.stroke(); }
  ig.fillStyle = '#fff'; ig.beginPath(); ig.arc(ox, oy, 3, 0, 7); ig.fill();
  ig.font = '600 11px system-ui, sans-serif'; ig.fillStyle = 'rgba(255,255,255,.85)'; ig.textAlign = 'left'; ig.fillText(V.sunEl > -1 ? `air path ×${m < 10 ? m.toFixed(1) : Math.round(m)}` : 'sun is down', 8, s - 8);
}

// ---- ctl building blocks ------------------------------------------------------------------------------------------------------
const rngH = (id, lab, min, max, step, val, cls = '', slim = '') => `<label class="rng ${slim}"><span class="lab" id="${id}L">${lab}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" class="${cls}"></label>`;
const fill = id => { const r = $(id); if (r) r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); };
const put = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
const setLab = (id, t) => put($(id + 'L'), t);
const setVal = (id, v) => { const r = $(id); if (r) { r.value = v; fill(id); } };
const chip = (t, on) => `<span class="chip${on ? ' on' : ''}">${t}${on ? ' ✓' : ''}</span>`;
const pill = (act, t, on) => `<button class="pill" data-act="${act}" aria-pressed="${!!on}">${t}</button>`;
function ask(q, opts, right) {   // a prediction: options, then reveal
  return `<div class="q">${opts.map((o, k) => `<button class="opt" data-act="pick" data-k="${k}">${o}</button>`).join('')}</div>`;
}
function sunAnim(to, dur = 7) { V.anim = { from: V.sunEl, to, t0: now, dur }; sound.swish(); }

// ---- the eight steps ------------------------------------------------------------------------------------------------------------
const steps = [
  { eyebrow: '1 · Light', title: 'Sunlight is every colour at once', text: 'A prism pulls white light apart. Each colour is a wave of a different length. Slide through them.',
    hint: 'Slide all the way to each end of the rainbow.',
    enter() { st = { lam: 580, lo: false, hi: false }; V.sunEl = 62; },
    ctl: () => rngH('lam', 'Colour', 400, 700, 1, 580, 'rainbow') + `<div class="chips" id="chips"></div>`,
    input(id, v) { st.lam = v; if (v <= 430) st.lo = true; if (v >= 670) st.hi = true; sound.tick(900 - (v - 400) * 1.4); },
    update() { setLab('lam', `Colour <b>${st.lam} nm</b>`); put($('chips'), chip('Short end', st.lo) + chip('Long end', st.hi)); },
    status: () => st.lo && st.hi ? 'Short waves look blue, long waves red. Remember that.' : `<b>${st.lam} nm</b>, ${waveName(st.lam)}. ${st.lam < 500 ? 'A short wave: bent a lot.' : st.lam > 610 ? 'A long wave: bent least.' : 'In between.'}`,
    done: () => st.lo && st.hi,
    draw() {
      labBg(); const A = area(), w = A.x1 - A.x0, h = A.y1 - A.y0, by = A.y0 + h * 0.26, px = A.x0 + w * 0.3, s = Math.min(h * 0.4, w * 0.2), E = { x: px + s * 0.27, y: by + s * 0.03 };
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let l = 400; l <= 700; l += 10) { const sel = Math.abs(l - st.lam) < 5, th = rad(7 + (700 - l) / 300 * 19), dx = A.x1 - E.x; g.strokeStyle = wlToCss(l); g.globalAlpha = sel ? 1 : 0.2; g.lineWidth = sel ? 4 : 3; g.beginPath(); g.moveTo(E.x, E.y); g.lineTo(A.x1, E.y + Math.tan(th) * dx); g.stroke(); }
      g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(A.x0, by); g.lineTo(px - s * 0.27, by); g.lineTo(E.x, E.y); g.stroke(); g.restore();
      g.fillStyle = 'rgba(255,255,255,.08)'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px - s * 0.55, by + s * 0.5); g.lineTo(px + s * 0.55, by + s * 0.5); g.lineTo(px, by - s * 0.62); g.closePath(); g.fill(); g.stroke();
      const cy = A.y0 + h * 0.84, amp = h * 0.07, wl = st.lam * w / 1500; g.strokeStyle = wlToCss(st.lam); g.lineWidth = 3; g.beginPath();
      for (let x = A.x0; x <= A.x1; x += 3) { const y = cy + amp * Math.sin((x - A.x0) / wl * 6.2832 - now * 3); x === A.x0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
      const xa = A.x0 + wl * 0.25 + wl * 0.0, ya = cy - amp - 9; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xa + wl, ya); g.moveTo(xa, ya - 4); g.lineTo(xa, ya + 4); g.moveTo(xa + wl, ya - 4); g.lineTo(xa + wl, ya + 4); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '600 11.5px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('one wave', xa + wl / 2, ya - 6); g.textAlign = 'left';
    } },

  { eyebrow: '2 · Bounce', title: 'Air throws short waves around', text: 'Light crossing the air hits tiny molecules. Fire photons of each colour and count how many bounce.',
    hint: 'Fire at least 30 photons of blue, green and red.',
    enter() { st = { lam: 450, ph: [], tally: [{ f: 0, s: 0 }, { f: 0, s: 0 }, { f: 0, s: 0 }] }; V.sunEl = 62; },
    ctl: () => rngH('lam', 'Colour', 400, 700, 1, 450, 'rainbow') + `<button class="go" data-act="fire" style="height:40px">Fire 30 photons</button><div class="chips grow" id="chips" style="flex:1 1 0"></div>`,
    input(id, v) { st.lam = v; },
    act(a) { if (a !== 'fire') return; const gi = this.grp(st.lam), box = this.box(); for (let k = 0; k < 30; k++) { const sc = Math.random() < scatterChance(st.lam); st.ph.push({ t0: now + k * 0.045, y: box.y0 + 8 + Math.random() * (box.y1 - box.y0 - 16), lam: st.lam, gi, sx: sc ? box.x0 + 10 + Math.random() * (box.x1 - box.x0 - 20) : null, ang: Math.random() * 6.28, hit: false, fired: false }); } sound.swish(); },
    grp: l => l < 490 ? 0 : l < 600 ? 1 : 2,
    box() { const A = area(), w = A.x1 - A.x0, h = A.y1 - A.y0; return { x0: A.x0 + w * 0.14, x1: A.x1 - w * 0.03, y0: A.y0 + h * 0.03, y1: A.y0 + h * 0.58, A, w, h }; },
    update() { setLab('lam', `Colour <b>${st.lam} nm</b>`); const n = ['Blue', 'Green', 'Red']; put($('chips'), st.tally.map((t, k) => chip(n[k], t.f >= 30)).join('')); },
    status() { const t = st.tally, n = ['Blue', 'Green', 'Red'], parts = t.map((x, k) => x.f ? `${n[k]} <b>${Math.round(x.s / x.f * 100)}%</b>` : null).filter(Boolean); return this.done() ? 'Blue bounced far more than red. Shorter wave, bigger throw.' : parts.length ? `Bounced: ${parts.join(' · ')}` : 'Pick a colour, then fire.'; },
    done: () => st.tally.every(t => t.f >= 30),
    draw() {
      labBg(); const b = this.box(), A = b.A; g.fillStyle = 'rgba(120,160,255,.06)'; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 10); g.fill(); g.stroke();
      g.fillStyle = 'rgba(165,195,255,.5)'; for (const m of MOLS) { g.beginPath(); g.arc(b.x0 + 8 + m.x * (b.x1 - b.x0 - 16), b.y0 + 8 + m.y * (b.y1 - b.y0 - 16), 1.7, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('a box of air', b.x0 + 8, b.y0 - 5);
      g.save(); g.shadowColor = wlToCss(st.lam); g.shadowBlur = 12; g.strokeStyle = wlToCss(st.lam); g.lineWidth = 4; g.beginPath(); g.moveTo(A.x0 + 6, b.y0); g.lineTo(A.x0 + 6, b.y1); g.stroke(); g.restore();
      const sp = (b.x1 - b.x0) * 0.8, keep = [];
      for (const p of st.ph) { const t = now - p.t0; if (t < 0) { keep.push(p); continue; } if (!p.fired) { p.fired = true; st.tally[p.gi].f++; }
        let x = A.x0 + 6 + t * sp * 1.2, y = p.y, life = 1;
        if (p.sx !== null && x >= p.sx) { if (!p.hit) { p.hit = true; st.tally[p.gi].s++; sound.tink(p.lam); } const d = x - p.sx; life = 1 - d / (sp * 0.9); x = p.sx + Math.cos(p.ang) * d; y = p.y + Math.sin(p.ang) * d; if (life <= 0) continue; }
        else if (x > A.x1 + 10) continue;
        keep.push(p); g.globalAlpha = Math.max(0, life); g.fillStyle = wlToCss(p.lam); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); if (p.hit) { g.strokeStyle = wlToCss(p.lam); g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.sx, p.y); g.lineTo(x, y); g.stroke(); } g.globalAlpha = 1; }
      st.ph = keep;
      const cols = ['#6aa5ff', '#6ee6a0', '#ff7060'], by1 = A.y1 - 18, mh = (A.y1 - b.y1) * 0.5, bw = Math.min(54, b.w * 0.14), names = ['Blue', 'Green', 'Red'];
      st.tally.forEach((t, k) => { const x = b.x0 + (b.x1 - b.x0) * (0.18 + k * 0.32), f = t.f ? t.s / t.f : 0; g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x - bw / 2, by1 - mh, bw, mh); g.fillStyle = cols[k]; g.fillRect(x - bw / 2, by1 - mh * f, bw, mh * f); g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '600 11.5px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(names[k], x, by1 + 13); if (t.f) g.fillText(Math.round(f * 100) + '%', x, by1 - mh * f - 4); }); g.textAlign = 'left';
    } },

  { eyebrow: '3 · The sky', title: 'A sky is thrown blue light', text: 'Sunlight flies straight. The blue gets thrown in every direction, so you see it from all around. Take the air away.',
    hint: 'Press the button, then put the air back.',
    enter() { st = { air: true, off: false, back: false }; V.sunEl = 62; V.atm = { ...EARTH }; V.opts = {}; },
    ctl: () => `<button class="go" data-act="air" id="airBtn" style="height:48px;flex:1 1 100%"></button>`,
    act(a) { if (a !== 'air') return; st.air = !st.air; V.atm = { ...EARTH, tau: st.air ? EARTH.tau : 0 }; if (!st.air) st.off = true; else if (st.off) st.back = true; sound.pop(); },
    update() { $('airBtn').textContent = st.air ? 'Remove the air' : 'Put the air back'; },
    status: () => st.air ? 'Air on. Blue is thrown at you from every direction.' : 'No air, nothing to throw the light: a black sky, even at noon.',
    done: () => st.back, draw() { drawSky(); } },

  { eyebrow: '4 · Sunset', title: 'Now let the sun sink', text: 'The sun is going down. Before you drag it: what colour will the sky near the sun turn?',
    hint: 'Guess first, then drag the sun down (or press play).',
    enter() { st = { pick: -1, low: false }; V.sunEl = 62; V.atm = { ...EARTH }; V.opts = {}; },
    ctl() { return st.pick < 0 ? `<div class="chips" style="flex:1 1 100%;font-size:13px;color:#a7b0c8">Your guess:</div>` + ask('', ['Blue', 'White', 'Orange and red', 'Green'], 2) : rngH('sun', 'Sun height', -4, 85, 0.5, V.sunEl, '', 'slim') + `<button class="go" data-act="play" style="height:40px">▶ Play the sunset</button>`; },
    act(a, el) { if (a === 'pick') { st.pick = +el.dataset.k; sound.pop(); rebuild(); } else if (a === 'play') sunAnim(-3, 7); },
    input(id, v) { V.sunEl = v; V.anim = null; },
    update() { setLab('sun', `Sun <b>${Math.round(V.sunEl)}°</b>`); setVal('sun', V.sunEl); if (st.pick >= 0 && V.sunEl <= 6) st.low = true; },
    status() { if (st.pick < 0) return 'Pick one. A guess is better than no guess.'; const m = airmass(V.sunEl); if (st.low) return `${st.pick === 2 ? 'Yes. ' : 'Not that. '}${Math.round(m)}× more air than at noon: the blue is gone, red survives.`; return `Sun ${Math.round(V.sunEl)}°. Its light crosses <b>${m < 10 ? m.toFixed(1) : Math.round(m)}×</b> the air of noon. Keep going.`; },
    done: () => st.low, drag: () => st.pick >= 0, draw() { drawSky(); } },

  { eyebrow: '5 · Violet', title: 'So why isn’t the sky violet?', text: 'Violet is even shorter than blue, so it should be thrown most. Three things hide it. Switch each one on.',
    hint: 'Turn on all three.',
    enter() { st = { sun: false, soak: false, eye: false }; V.sunEl = 62; V.atm = { ...EARTH }; V.opts = { realSun: false, soak: false, eye: false }; },
    ctl: () => `<div class="chips" style="flex:1 1 100%" id="chips"></div>`,
    act(a) { if (a === 'sun' || a === 'soak' || a === 'eye') { st[a] = !st[a]; V.opts = { realSun: st.sun, soak: st.soak, eye: st.eye }; sound.tick(st[a] ? 800 : 500); } },
    update() { put($('chips'), pill('sun', 'The sun makes less violet', st.sun) + pill('soak', 'Air soaks some up', st.soak) + pill('eye', 'Eyes barely see it', st.eye)); },
    status() { const n = +st.sun + +st.soak + +st.eye; return n === 3 ? 'Violet is there, just weak and unseen. You see blue.' : n ? `${n} of 3 on. The lilac is turning blue.` : 'With nothing hiding it, the sky would be pale violet.'; },
    done: () => st.sun && st.soak && st.eye, draw() { drawSky(); } },

  { eyebrow: '6 · Clouds', title: 'Why are clouds white?', text: 'Air molecules are tiny. Cloud droplets are huge. Slide the particles from tiny to huge and watch the colour.',
    hint: 'Slide to the big end.',
    enter() { st = { size: 0 }; V.sunEl = 50; V.atm = { n: 4, tau: 0.14, absorb: null }; V.opts = {}; },
    ctl: () => rngH('size', 'Particles', 0, 4, 0.05, 0),
    input(id, v) { st.size = v; V.atm = { n: 4 - v, tau: 0.14, absorb: null }; },
    update() { setLab('size', `Size <b>${['tiny', 'small', 'medium', 'big', 'huge'][Math.min(4, Math.round(st.size))]}</b>`); fill('size'); },
    status: () => st.size >= 3.6 ? 'Big drops throw every colour alike, so it stays white. A cloud.' : st.size > 0.4 ? 'The blue is fading. Keep going.' : 'Tiny particles: blue is thrown most.',
    done: () => st.size >= 3.6, draw() { drawSky(); } },

  { eyebrow: '7 · Mars', title: 'A sunset on Mars', text: 'Mars is wrapped in fine red dust. Guess first: what colour is the sky at noon, and at sunset?',
    hint: 'Switch to Mars, then lower the sun.',
    enter() { st = { pick: -1, low: false }; V.sunEl = 45; V.mars = false; V.atm = { ...EARTH }; V.opts = {}; },
    ctl() { return st.pick < 0 ? `<div class="chips" style="flex:1 1 100%;font-size:13px;color:#a7b0c8">Your guess:</div>` + ask('', ['Blue day, red sunset', 'Orange day, blue sunset', 'Red day, red sunset', 'Black all day'], 1) : `<div class="chips" id="chips" style="flex:1 1 100%"></div>` + rngH('sun', 'Sun height', -4, 85, 0.5, V.sunEl, '', 'slim'); },
    act(a, el) { if (a === 'pick') { st.pick = +el.dataset.k; V.mars = true; sound.pop(); rebuild(); } else if (a === 'earth' || a === 'mars') { V.mars = a === 'mars'; sound.tick(V.mars ? 500 : 800); } },
    input(id, v) { V.sunEl = v; V.anim = null; },
    update() { if (st.pick < 0) return; put($('chips'), pill('earth', 'Earth', !V.mars) + pill('mars', 'Mars', V.mars)); setLab('sun', `Sun <b>${Math.round(V.sunEl)}°</b>`); setVal('sun', V.sunEl); if (V.mars && V.sunEl <= 8) st.low = true; },
    status() { if (st.pick < 0) return 'Pick one. Then you get to see Mars.'; if (st.low) return `${st.pick === 1 ? 'Yes. ' : 'Not that. '}Dust throws blue toward the sun: a blue sunset glow.`; return V.mars ? 'Butterscotch: red-brown dust, thin air. Now lower the sun.' : 'This is Earth. Switch to Mars.'; },
    done: () => st.low, drag: () => st.pick >= 0, draw() { drawSky(); } },

  { eyebrow: '8 · Challenge', title: 'Build a green sunset', text: 'You own an alien planet. Make its setting sun green, and still bright. Scattering alone cannot do it.',
    hint: 'Some gases eat one colour of light. Which colour makes orange?',
    enter() { st = { size: 0, tau: 0.3, gas: null }; V.sunEl = 3; V.atm = { n: 4, tau: 0.3, absorb: null }; V.opts = {}; },
    ctl: () => rngH('size', 'Particles', 0, 4, 0.05, 0, '', 'slim') + rngH('tau', 'Thickness', 0.05, 0.5, 0.01, 0.3, '', 'slim') + `<div class="chips" id="chips" style="flex:1 1 100%"></div>`,
    input(id, v) { if (id === 'size') st.size = v; else st.tau = v; V.atm = { n: 4 - st.size, tau: st.tau, absorb: st.gas }; },
    act(a) { if (a === 'g0' || a === 'g1' || a === 'g2') { st.gas = [null, 'red', 'blue'][+a[1]]; V.atm = { n: 4 - st.size, tau: st.tau, absorb: st.gas }; sound.tick(600 + 120 * +a[1]); } },
    update() { setLab('size', `Size <b>${['tiny', 'small', 'medium', 'big', 'huge'][Math.min(4, Math.round(st.size))]}</b>`); setLab('tau', `Air <b>${st.tau.toFixed(2)}</b>`); fill('size'); fill('tau'); put($('chips'), pill('g0', 'No gas', !st.gas) + pill('g1', 'Eats red', st.gas === 'red') + pill('g2', 'Eats blue', st.gas === 'blue')); },
    sun() { const s = sunRGB(3, V.atm, V.opts); return { h: hue(s.norm), sat: saturation(s.norm), bright: s.bright }; },
    status() { const s = this.sun(); if (this.done()) return 'Green! It needed a gas that eats red; scattering only makes red.'; return `The sun looks <b>${s.sat < 0.3 ? 'whitish' : hueName(s.h)}</b>${s.h > 85 && s.h < 165 && s.sat > 0.3 ? ' but is too dim. Thin the air.' : '.'}`; },
    done() { const s = this.sun(); return s.h > 85 && s.h < 165 && s.sat > 0.3 && s.bright >= 0.5; }, draw() { drawSky(); } },
];

// ---- flow ---------------------------------------------------------------------------------------------------------------------
const dots = $('dots'); dots.innerHTML = steps.map(() => '<i></i>').join('');
function rebuild() { ctlEl.innerHTML = steps[S.i].ctl(); ctlEl.querySelectorAll('input[type=range]').forEach(r => fill(r.id)); }
function go(i) {
  S.i = clamp(i, 0, steps.length - 1); const s = steps[S.i]; V.anim = null; V.mars = false; st = {}; s.enter(); rebuild();
  $('eyebrow').textContent = s.eyebrow; $('title').textContent = s.title; $('text').textContent = s.text; $('inset').classList.toggle('off', S.i < 2);
  $('back').hidden = S.i === 0; $('next').textContent = S.i === steps.length - 1 ? 'Finish' : 'Continue'; S.hintUntil = 0; gridKey = ''; layout(); refresh(true);
}
function refresh(force) {
  const s = steps[S.i]; s.update?.(); const d = !!S.done[S.i] || !!s.done();
  if (d && !S.done[S.i] && !force) { S.done[S.i] = true; sound.pop(); } else if (d) S.done[S.i] = true;
  $('next').disabled = !S.done[S.i]; put(statusEl, now < S.hintUntil ? s.hint : s.status());
  [...dots.children].forEach((e, k) => { e.className = k === S.i ? 'on' : S.done[k] ? 'done' : ''; });
}
ctlEl.addEventListener('input', e => { const t = e.target; if (t.type !== 'range') return; fill(t.id); steps[S.i].input?.(t.id, +t.value); refresh(); });
ctlEl.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; steps[S.i].act?.(b.dataset.act, b); refresh(); });
$('hintBtn').onclick = () => { S.hintUntil = now + 7; refresh(); };
$('back').onclick = () => { if (S.i > 0) go(S.i - 1); };
$('next').onclick = () => { if (!S.done[S.i]) return; if (S.i === steps.length - 1) finish(); else go(S.i + 1); };
function finish() { const e = $('end'); e.hidden = false; e.classList.remove('gone'); sound.win(); }
$('againBtn').onclick = () => { S.done = []; $('end').hidden = true; go(0); };
$('stayBtn').onclick = () => { $('end').classList.add('gone'); setTimeout(() => $('end').hidden = true, 800); };
$('startBtn').onclick = () => { sound.start(); $('start').classList.add('gone'); setTimeout(() => $('start').hidden = true, 800); };
const MIC = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>', MUTED = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
const paintMute = () => { $('mute').innerHTML = sound.muted ? MUTED : MIC; }; $('mute').onclick = () => { sound.toggle(); paintMute(); }; paintMute();

// drag the sun
let dragging = false;
const sunFromY = e => { const el = clamp((horizon - e.clientY) / ppd, -4, 85); V.sunEl = el; V.anim = null; setVal('sun', el); refresh(); };
cv.addEventListener('pointerdown', e => { if (!steps[S.i]?.drag?.()) return; dragging = true; cv.setPointerCapture(e.pointerId); sunFromY(e); });
cv.addEventListener('pointermove', e => { if (dragging) sunFromY(e); });
cv.addEventListener('pointerup', () => { dragging = false; }); cv.addEventListener('pointercancel', () => { dragging = false; });

let lastSun = 99;
function frame(t) {
  now = t / 1000;
  if (V.anim) { const a = V.anim, k = clamp((now - a.t0) / a.dur, 0, 1), e = k * k * (3 - 2 * k); V.sunEl = a.from + (a.to - a.from) * e; setVal('sun', V.sunEl); if (k >= 1) V.anim = null; }
  if (S.i >= 0) { steps[S.i].draw(); if (!$('inset').classList.contains('off')) drawInset(); refresh(); if (Math.abs(V.sunEl - lastSun) > 0.3) { lastSun = V.sunEl; sound.setSun(V.sunEl); } }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { layout(); });
layout(); go(0); requestAnimationFrame(frame);
window.__sky = { go, S, V, steps, finish, sound, pos: () => ({ x: sunX, y: horizon - V.sunEl * ppd, ppd }), get st() { return st; } };
const q = new URLSearchParams(location.search); if (q.get('skip')) { $('start').hidden = true; if (q.get('scene')) go(+q.get('scene') - 1); }
