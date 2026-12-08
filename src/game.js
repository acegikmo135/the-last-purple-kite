// ---------- UI, scenes and the main loop ----------
import './style.css';
import { Application, Container, Rectangle } from 'pixi.js';
import { TAU, rand, pick, clamp, Ease, tween, killTweens, parts, txt, puff, hearts, popText, confetti, splat, updateParts, drawParts } from './util.js';
import { SKY_SIZE, COLORS, PURPLE, PIP, makeKite, countColor, makeOriginalSky, makeSandboxSky, makeLayout } from './sim.js';
import { Sound } from './sound.js';
import { drawKite, drawBg, drawCopybot } from './art.js';
import { Machine } from './machine.js';
import { Gfx } from './gfx.js';
import { view, area } from './state.js';

const $ = id => document.getElementById(id);
let app, g, canvas, iconGfx, iconLayer;
let W = 0, H = 0, time = 0;
const pointer = { x: 0, y: 0, down: false };

const ICON = {
  arrow: '<svg viewBox="0 0 24 24"><path d="M4 12h15M13 5l7 7-7 7" fill="none"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M19 12 A7 7 0 1 1 16.5 6.8 M19 3.5 V8.5 H14" fill="none"/></svg>',
  fast: '<svg viewBox="0 0 24 24"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19z" fill="none"/></svg>',
  on: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z M16 8q3 4 0 8 M19 5q6 7 0 14" fill="none"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z M17 9l5 6 M22 9l-5 6" fill="none"/></svg>',
};

// ---- UI helpers ----
const UI = {
  hint(s) { const h = $('hint'); if (h.textContent === s) return; h.textContent = s; h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); },
  show(id, on, display = 'flex') { $(id).style.display = on ? display : 'none'; },
  // buttons({next:'arrow'|'play', reset, fast, edit})
  buttons(o = {}) {
    const nb = $('nextBtn'), was = nb.style.display === 'flex';
    if (o.next) { nb.innerHTML = ICON[o.next]; if (!was) { nb.classList.remove('appear'); void nb.offsetWidth; nb.classList.add('appear'); Sound.pop(); } }
    this.show('nextBtn', !!o.next); this.show('resetBtn', !!o.reset); this.show('fastBtn', !!o.fast); this.show('editBtn', !!o.edit);
    this.measure();
  },
  fastIcon(auto) { $('fastBtn').innerHTML = auto ? ICON.pause : ICON.fast; },
  measure() {
    view.top = H < 520 ? 72 : 116;
    const bar = $('bottombar'), kids = [...bar.querySelectorAll('#buttons > *, #ctl > *')].some(e => e.style.display && e.style.display !== 'none');
    view.bottom = kids ? Math.max(0, H - bar.getBoundingClientRect().top) : 0;
  },
};

// palette of colour swatches (scene 2 uses 7, sandbox uses 8)
let selColor = 0, selDeco = 1, onPaletteChange = null;
function buildPalette(n, sel) {
  const p = $('palette'); p.innerHTML = ''; selColor = sel;
  for (let c = 0; c < n; c++) {
    const b = document.createElement('button'); b.className = 'sw' + (c === sel ? ' sel' : ''); b.style.background = COLORS[c].main; b.setAttribute('aria-label', COLORS[c].name);
    b.onclick = () => { selColor = c; [...p.children].forEach((e, i) => e.classList.toggle('sel', i === c)); drawDecoIcons(); if (onPaletteChange) onPaletteChange(c); };
    p.appendChild(b);
  }
}
function buildDecos() {
  const d = $('decos'); d.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const b = document.createElement('button'); b.className = 'deco' + (i === selDeco ? ' sel' : ''); const cv = document.createElement('canvas'); cv.width = cv.height = 80; b.appendChild(cv);
    b.onclick = () => { selDeco = i; [...d.children].forEach((e, j) => e.classList.toggle('sel', j === i)); };
    d.appendChild(b);
  }
}
function drawDecoIcons() {   // little kite pictures on the decoration buttons, drawn with Pixi then copied over
  [...$('decos').children].forEach((b, i) => {
    iconGfx.begin(); drawKite(iconGfx, 40, 34, 24, makeKite(selColor, i, true), 0, { rot: 0, tailN: 2 });
    const cv = app.renderer.extract.canvas({ target: iconLayer, frame: new Rectangle(0, 0, 80, 80), resolution: 1 });
    const c = b.firstChild.getContext('2d'); c.clearRect(0, 0, 80, 80); c.drawImage(cv, 0, 0);
  });
}
function tapFeedback(x, y) { Sound.pop(); puff(x, y, '#fff', 6); }

// ---- shared state ----
const shared = { original: makeOriginalSky(), layout: makeLayout(), mine: null, m: null };

// =========================================================
// Scene 1: Meet Pip
// =========================================================
const S1 = {
  size: () => Math.min(W, H) * 0.14,
  enter() {
    this.p = { x: W / 2, y: H * 0.42, vx: 0, vy: 0, sx: 1, sy: 1, gT: 0, last: -9 };
    this.drag = false; this.dragged = 0; this.done = false;
    UI.hint('Drag Pip!'); UI.buttons({});
  },
  giggle() {
    const p = this.p; if (time - p.last < 1.2) return; p.last = time; p.gT = 0.7;
    Sound.giggle(); hearts(p.x, p.y - this.size(), 3);
  },
  down(x, y) {
    const p = this.p, s = this.size();
    if (Math.hypot(x - p.x, y - p.y) < s * 1.1) {
      this.drag = true; this.off = { x: p.x - x, y: p.y - y }; this.giggle();
      p.sx = 1.3; p.sy = 0.75; tween(p, { sx: 1, sy: 1 }, 0.5, Ease.elastic);
      return true;
    }
    // tap in the sky = a puff of wind that nudges Pip away
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1, imp = Math.max(0, 1 - d / (W * 0.5)) * 900;
    p.vx += dx / d * imp; p.vy += dy / d * imp * 0.6; p.gT = 0.4;
    return false;
  },
  move(x, y) { if (this.drag) this.dragged += Math.hypot(x - this.lx, y - this.ly); this.lx = x; this.ly = y; },
  up() { this.drag = false; },
  update(dt) {
    const p = this.p, s = this.size();
    let tx, ty;
    if (this.drag) { tx = pointer.x + this.off.x; ty = pointer.y + this.off.y; }
    else { tx = W / 2 + Math.sin(time * 0.8) * W * 0.04; ty = H * 0.42 + Math.sin(time * 1.3) * H * 0.025; }
    tx = clamp(tx, s, W - s); ty = clamp(ty, view.top + s * 0.8, H * 0.8 - s);
    const k = this.drag ? 120 : 14, c = this.drag ? 16 : 3.5;
    p.vx += ((tx - p.x) * k - p.vx * c) * dt; p.vy += ((ty - p.y) * k - p.vy * c) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.gT = Math.max(0, p.gT - dt);
    if (this.drag && Math.random() < dt * 2) this.giggle();
    if (!this.done && this.dragged > 350) { this.done = true; UI.hint('Hi, Pip!'); UI.buttons({ next: 'arrow' }); }
  },
  draw(g, t) {
    const p = this.p, s = this.size(), sp = Math.hypot(p.vx, p.vy), ax = W / 2, ay = H * 0.9;
    const by = p.y + 0.9 * s * p.sy;
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + p.x) / 2, (ay + by) / 2 + 30, p.x, by); g.stroke();
    g.fillStyle = '#a0662b'; g.beginPath(); g.arc(ax, ay, 14, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(ax, ay, 8, 0, TAU); g.stroke();
    const st = 1 + Math.min(sp / 1800, 0.25);
    drawKite(g, p.x, p.y, s, PIP, t, { rot: clamp(p.vx / 900, -0.5, 0.5) + Math.sin(t * 40) * 0.15 * p.gT, sx: p.sx / st, sy: p.sy * st, wig: Math.min(1, sp / 500) + p.gT, mood: p.gT > 0 ? 'giggle' : 'happy', look: pointer, tailN: 7 });
  },
};

// =========================================================
// Scene 2: You are the AI (look 3s, spray from memory, compare)
// =========================================================
const S2 = {
  rect() { const A = area(), m = Math.min(W, H) * 0.03; return { x: m, y: A.y, w: W - 2 * m, h: A.h }; },
  ks() { const r = this.rect(); return Math.min(r.w / 6, r.h / 5) * 0.4; },
  enter() {
    this.phase = 'look'; this.t = 3; this.lastTick = 4; this.mine = []; this.last = null;
    this.kites = shared.original.map((k, i) => ({ k, n: shared.layout[i], a: 0, seed: rand(0, 6) }));
    this.kites.forEach((o, i) => tween(o, { a: 1 }, 0.4, Ease.back, i * 0.03));
    buildPalette(7, 0); UI.show('palette', true); $('palette').style.visibility = 'hidden'; UI.buttons({});
    UI.hint('Remember!');
  },
  leave() { $('palette').style.visibility = 'visible'; UI.show('palette', false); },
  toXY(n) { const r = this.rect(); return { x: r.x + n.x * r.w, y: r.y + n.y * r.h }; },
  place(x, y) {
    const r = this.rect(); if (this.mine.length >= SKY_SIZE || x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return;
    const o = { k: makeKite(selColor, 0, selColor === PURPLE), n: { x: (x - r.x) / r.w, y: (y - r.y) / r.h }, a: 0, seed: rand(0, 6) };
    this.mine.push(o); tween(o, { a: 1 }, 0.35, Ease.back);
    splat(x, y, COLORS[selColor].main, this.ks() * 0.9); Sound.splat(); this.last = { x, y };
    if (this.mine.length === SKY_SIZE) { this.phase = 'wait'; this.wait = 0.9; }
  },
  down(x, y) { if (this.phase === 'spray') { this.place(x, y); return true; } return false; },
  move(x, y) {
    if (this.phase === 'spray' && pointer.down && this.last && Math.hypot(x - this.last.x, y - this.last.y) > this.ks() * 1.1) this.place(x, y);
  },
  update(dt) {
    if (this.phase === 'look') {
      this.t -= dt; const n = Math.ceil(this.t); if (n < this.lastTick && n > 0) { Sound.tick(); } this.lastTick = n;
      if (this.t <= 0) {
        this.kites.forEach(o => { const p = this.toXY(o.n); puff(p.x, p.y, COLORS[o.k.c].light, 4); }); Sound.poof();
        this.kites = []; this.phase = 'spray'; $('palette').style.visibility = 'visible'; UI.hint('Spray it from memory!');
      }
    } else if (this.phase === 'wait') {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.phase = 'reveal'; shared.mine = this.mine.map(o => o.k); this.rev = { a: 0 }; tween(this.rev, { a: 1 }, 0.6, Ease.back);
        UI.show('palette', false); UI.buttons({ next: 'arrow', reset: true });
        const n = shared.mine.filter(k => k.c === PURPLE).length;
        UI.hint(n === 2 ? 'Perfect! Still, copies drift.' : 'Copies drift!');
        if (n < 2) Sound.sad(); else Sound.giggle();
      }
    }
  },
  onReset() { this.enter(); },
  panels() {
    const A = area(), land = W > H * 1.1, gap = 18;
    let pw, ph;
    if (land) { pw = Math.min((W - 3 * gap) / 2, (A.h - 70) * 1.2); ph = pw / 1.2; const y = A.y + (A.h - ph - 60) / 2 + 28; return { pw, ph, a: { x: W / 2 - gap / 2 - pw, y }, b: { x: W / 2 + gap / 2, y } }; }
    ph = Math.min((A.h / 2 - 66), W * 0.8 / 1.2); pw = ph * 1.2;
    return { pw, ph, a: { x: (W - pw) / 2, y: A.y + 26 }, b: { x: (W - pw) / 2, y: A.y + 26 + ph + 70 } };
  },
  drawPanel(g, x, y, pw, ph, label, list, layoutFn, t) {
    rr(g, x - 6, y - 6, pw + 12, ph + 12, 16); g.fillStyle = '#fff'; g.fill();
    rr(g, x, y, pw, ph, 10); g.fillStyle = '#bfe9ff'; g.fill();
    const s = Math.min(pw / 6, ph / 5) * 0.38;
    list.forEach((k, i) => { const n = layoutFn(i); if (k.c === PURPLE) { g.fillStyle = 'rgba(255,200,0,0.6)'; g.beginPath(); g.arc(x + n.x * pw, y + n.y * ph, s * 1.3, 0, TAU); g.fill(); } drawKite(g, x + n.x * pw, y + n.y * ph, s, k, t, { tailN: 1, rot: 0 }); });
    txt(g, label, x + pw / 2, y - 22, 26);
    const r = Math.min(14, pw / 17), cy = y + ph + 20;
    for (let c = 0; c < 7; c++) {
      const n = countColor(list, c), cx = x + pw / 2 + (c - 3) * r * 2.5;
      g.globalAlpha = n ? 1 : 0.35; g.fillStyle = COLORS[c].main; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.lineWidth = c === PURPLE ? 3 : 1.5; g.strokeStyle = c === PURPLE ? '#ffc400' : '#fff'; g.stroke(); g.globalAlpha = 1;
      txt(g, String(n), cx, cy + 1, r * 1.2, '#fff', 'center', COLORS[c].dark);
    }
  },
  draw(g, t) {
    if (this.phase === 'look' || this.phase === 'spray' || this.phase === 'wait') {
      const list = this.phase === 'look' ? this.kites : this.mine, s = this.ks();
      for (const o of list) { const p = this.toXY(o.n); if (o.a > 0.01) drawKite(g, p.x, p.y, s * o.a, o.k, t, { seed: o.seed, tailN: 3 }); }
      if (this.phase === 'look') { const A = area(); g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(W - 50, A.y + 30, 34, 0, TAU); g.fill(); txt(g, String(Math.max(1, Math.ceil(this.t))), W - 50, A.y + 32, 44, '#ff4d5e', 'center', null); }
      else {
        txt(g, `${this.mine.length}/${SKY_SIZE}`, W - 14, area().y + 18, 28, '#2b2d5c', 'right');
        if (this.phase === 'spray' && pointer.x) { const r = this.rect(); if (pointer.x > r.x && pointer.x < r.x + r.w && pointer.y > r.y && pointer.y < r.y + r.h) drawKite(g, pointer.x, pointer.y, this.ks(), makeKite(selColor, 0, selColor === PURPLE), t, { alpha: 0.45, tailN: 3 }); }
      }
    } else {
      const P = this.panels(), a = this.rev.a, sc = Math.max(0.01, a);
      g.save(); g.translate(W / 2, area().y + area().h / 2); g.scale(sc, sc); g.translate(-W / 2, -(area().y + area().h / 2));
      this.drawPanel(g, P.a.x, P.a.y, P.pw, P.ph, 'Before', shared.original, i => shared.layout[i], t);
      this.drawPanel(g, P.b.x, P.b.y, P.pw, P.ph, 'You', shared.mine, i => this.mine[i].n, t);
      const n = shared.mine.filter(k => k.c === PURPLE).length;
      drawKite(g, P.b.x + P.pw + 6, P.b.y - 4, Math.min(W, H) * 0.06, PIP, t, { mood: n < 2 ? 'sad' : 'giggle', tailN: 2 });
      g.restore();
    }
  },
};

// =========================================================
// Scenes 3-6 share the Machine
// =========================================================
function newMachine(opts) {
  const m = new Machine(opts); shared.m = m; UI.fastIcon(false);
  m.onAutoStop = () => UI.fastIcon(false);
  return m;
}
function toggleAuto(m) { m.setAuto(!m.auto); UI.fastIcon(m.auto); }
const machineScene = {
  update(dt) { this.m.update(dt); },
  draw(g, t) { this.m.draw(g, t); },
  down(x, y) { return this.m.down(x, y); },
  move(x, y) { this.m.move(x, y); },
  up(x, y) { this.m.up(x, y); },
  onFast() { toggleAuto(this.m); },
  onReset() { this.m.reset(); UI.fastIcon(false); this.afterReset(); },
  afterReset() {},
};

// ---- Scene 3: Copybot takes over ----
const S3 = Object.assign({}, machineScene, {
  enter() {
    this.m = newMachine({ original: shared.original, tracked: PURPLE, colors: [0, 1, 2, 3, 4, 5, 6] });
    this.m.onPull = info => {
      if (info.gen === 1) UI.buttons({ reset: true, fast: true });
      UI.hint(info.gen < 3 ? 'Pull again!' : 'Looks fine, right?');
      if (info.gen === 6) UI.buttons({ reset: true, fast: true, next: 'arrow' });
      if (Math.random() < 0.3) this.m.say(pick(['Perfect!', 'Easy!', 'Nailed it!']), 1.2);
    };
    UI.hint('Pull!'); UI.buttons({});
  },
  afterReset() { UI.hint('Pull!'); UI.buttons({}); },
});

// ---- Scene 4: Pip is gone ----
const S4 = Object.assign({}, machineScene, {
  enter() {
    this.m = shared.m && shared.m.gen > 0 && shared.m.realCount === 0 && !shared.m.maxGen ? shared.m : newMachine({ original: shared.original, tracked: PURPLE, colors: [0, 1, 2, 3, 4, 5, 6] });
    UI.fastIcon(this.m.auto); this.m.onAutoStop = () => UI.fastIcon(false);
    this.after = 0; this.pulls = 0; this.m.gone = this.m.count() === 0;
    this.m.onPull = info => {
      this.pulls++;
      if (info.after > 0) { this.m.say('Lucky!', 1.5, 'lucky'); UI.hint('Pull again!'); }
      else {
        if (info.before > 0) { this.m.gone = true; Sound.sad(); UI.hint('Pip is gone.'); const L = this.m.layout(); puff(L.bx + 14, L.by - 20, '#9aa7ba', 10); }
        else this.after++;
        if (this.after >= 3) UI.hint('Purple stays gone.');
      }
      if (this.after >= 3 || this.pulls >= 12) UI.buttons({ reset: true, fast: true, next: 'arrow' });
    };
    if (this.m.gone) { UI.hint('Pip is gone.'); Sound.sad(); } else UI.hint('Pull again!');
    UI.buttons({ reset: true, fast: true });
  },
  afterReset() { this.m.gone = false; this.after = 0; this.pulls = 0; UI.hint('Pull again!'); UI.buttons({ reset: true, fast: true }); },
});

// ---- Scene 5: Save Pip (real kites per sky, 30 generations) ----
const S5 = Object.assign({}, machineScene, {
  enter() {
    this.m = newMachine({ original: shared.original, tracked: PURPLE, colors: [0, 1, 2, 3, 4, 5, 6], maxGen: 30, showReal: true });
    this.setupSlider(); this.finished = false;
    const m = this.m;
    m.onPull = info => {
      if (info.after === 0 && m.realCount === 0 && !this.finished) { this.finished = true; m.gone = true; m.setAuto(false); UI.fastIcon(false); Sound.sad(); UI.hint('Gone! Add real kites.'); UI.buttons({ reset: true, fast: true, next: 'arrow' }); $('resetBtn').classList.add('glow'); return; }
      if (info.gen >= 30) {
        this.finished = true; m.setAuto(false); UI.fastIcon(false);
        if (info.after > 0) { Sound.win(); confetti(W, 0, 90, true); UI.hint('Pip is safe!'); m.say('Wow!', 2, 'lucky'); UI.buttons({ reset: true, next: 'arrow' }); }
        else { m.gone = true; Sound.sad(); UI.hint('Pip is gone. Retry!'); UI.buttons({ reset: true, next: 'arrow' }); $('resetBtn').classList.add('glow'); }
      } else UI.hint(info.after === 0 ? 'Pip is gone...' : 'Keep going!');
    };
    UI.hint('Save Pip! Add real kites.'); UI.buttons({ reset: true, fast: true });
  },
  leave() { UI.show('sliderBox', false); $('resetBtn').classList.remove('glow'); },
  setupSlider() {
    const s = $('slider'); s.max = SKY_SIZE; s.value = 0; UI.show('sliderBox', true); this.syncSlider();
    s.oninput = () => { this.m.realCount = +s.value; this.syncSlider(); Sound.pop(); };
  },
  syncSlider() { const s = $('slider'); $('sliderLabel').textContent = 'Real: ' + s.value; s.style.setProperty('--p', (s.value / s.max * 100) + '%'); },
  afterReset() { this.finished = false; this.m.realCount = +$('slider').value; $('resetBtn').classList.remove('glow'); UI.hint('Save Pip! Add real kites.'); UI.buttons({ reset: true, fast: true }); },
});

// ---- Scene 6: Sandbox ----
const S6 = {
  enter() {
    this.phase = 'design'; this.design();
  },
  design() {
    this.phase = 'design'; this.m = null; UI.show('sliderBox', false);
    buildPalette(8, selColor || 0); buildDecos(); drawDecoIcons(); UI.show('palette', true); UI.show('decos', true);
    onPaletteChange = () => { puff(W / 2, H * 0.45, COLORS[selColor].light, 6); Sound.pop(); };
    UI.hint('Design a rare kite!'); UI.buttons({ next: 'play' }); this.pv = { sx: 1, sy: 1 };
  },
  leave() { UI.show('palette', false); UI.show('decos', false); UI.show('sliderBox', false); onPaletteChange = null; },
  start() {
    this.phase = 'run'; UI.show('palette', false); UI.show('decos', false);
    const rare = selColor, deco = selDeco;
    this.m = newMachine({ original: makeSandboxSky(rare, deco), tracked: rare, colors: [0, 1, 2, 3, 4, 5, 6, 7], showReal: true });
    const s = $('slider'); s.max = SKY_SIZE; s.value = 0; UI.show('sliderBox', true);
    const sync = () => { $('sliderLabel').textContent = 'Real: ' + s.value; s.style.setProperty('--p', (s.value / s.max * 100) + '%'); }; sync();
    s.oninput = () => { this.m.realCount = +s.value; sync(); Sound.pop(); };
    this.m.onPull = info => {
      const m = this.m;
      if (info.after === 0) { if (info.before > 0) Sound.sad(); UI.hint(m.realCount === 0 ? 'Gone for good!' : 'Real kites help!'); }
      else if (info.before === 0) { Sound.win(); popText('Back!', W / 2, H * 0.3, '#3ecf6e', 48); hearts(m.layout().bx + 14, m.layout().by, 4); UI.hint('Keep it alive!'); }
      else UI.hint('Keep it alive!');
    };
    UI.hint('Keep it alive!'); UI.buttons({ reset: true, fast: true, edit: true, next: 'arrow' });
  },
  onNext() { if (this.phase === 'design') { this.start(); return true; } return false; },
  onEdit() { this.design(); },
  onReset() { this.m.reset(); UI.fastIcon(false); UI.hint('Keep it alive!'); },
  onFast() { toggleAuto(this.m); },
  update(dt) { if (this.m) this.m.update(dt); },
  draw(g, t) {
    if (this.m) { this.m.draw(g, t); return; }
    const s = Math.min(W, H) * 0.2, x = W / 2, y = area().y + area().h * 0.45 + Math.sin(t * 2) * 8;
    drawKite(g, x, y, s, makeKite(selColor, selDeco, true), t, { sx: this.pv.sx, sy: this.pv.sy, tailN: 7, wig: 0.3, mood: 'happy', look: pointer });
  },
  down(x, y) {
    if (this.m) return this.m.down(x, y);
    const s = Math.min(W, H) * 0.2;
    if (Math.hypot(x - W / 2, y - (area().y + area().h * 0.45)) < s) { Sound.giggle(); this.pv.sx = 1.3; this.pv.sy = 0.75; tween(this.pv, { sx: 1, sy: 1 }, 0.5, Ease.elastic); hearts(x, y - 30, 3); return true; }
    return false;
  },
  move(x, y) { if (this.m) this.m.move(x, y); },
  up(x, y) { if (this.m) this.m.up(x, y); },
};

// =========================================================
// Scene 7: end card
// =========================================================
const S7 = {
  enter() {
    this.p = { sx: 1, sy: 1, gT: 0 };
    UI.hint('Real AI learning from AI can lose rare things too.\nA simplification!'); UI.buttons({ reset: true });
    confetti(W, 0, 60, true); Sound.win();
  },
  down(x, y) {
    const s = Math.min(W, H) * 0.16;
    if (Math.hypot(x - W / 2, y - H * 0.5) < s) { Sound.giggle(); this.p.gT = 0.7; this.p.sx = 1.3; this.p.sy = 0.75; tween(this.p, { sx: 1, sy: 1 }, 0.5, Ease.elastic); hearts(x, y - 30, 4); return true; }
    return false;
  },
  update(dt) { this.p.gT = Math.max(0, this.p.gT - dt); },
  onReset() { go(0); },
  draw(g, t) {
    const s = Math.min(W, H) * 0.16, y = H * 0.5 + Math.sin(t * 2) * 10;
    drawKite(g, W / 2, y, s, PIP, t, { sx: this.p.sx, sy: this.p.sy, tailN: 7, wig: 0.4 + this.p.gT, mood: 'giggle', rot: Math.sin(t * 40) * 0.12 * this.p.gT });
    drawCopybot(g, W * 0.2, H * 0.9, Math.min(W, H) * 0.09, t, { mood: 'smug' });
  },
};

// =========================================================
// scene switching + loop + input
// =========================================================
const scenes = [S1, S2, S3, S4, S5, S6, S7];
let cur = -1, scene = null, busy = false;

function buildDots() { const d = $('dots'); d.innerHTML = ''; scenes.forEach((_, i) => { const e = document.createElement('i'); e.onclick = () => go(i); d.appendChild(e); }); }
function go(n, instant) {
  if (busy) return; busy = true;
  const swap = () => {
    if (scene && scene.leave) scene.leave();
    killTweens(); parts.length = 0; $('resetBtn').classList.remove('glow');
    cur = n; scene = scenes[n]; scene.enter();
    [...$('dots').children].forEach((e, i) => e.classList.toggle('on', i === n));
    $('fade').style.opacity = 0; Sound.ambientTo(1, 0.5); busy = false;
  };
  if (instant) return swap();
  $('fade').style.opacity = 1; Sound.ambientTo(0.1, 0.3); setTimeout(swap, 330);
}

function resize() {
  W = view.W = window.innerWidth; H = view.H = window.innerHeight; if (app) app.renderer.resize(W, H); UI.measure();
}

function setPointer(e) { pointer.x = e.clientX; pointer.y = e.clientY; }
function bindInput() {
canvas.addEventListener('pointerdown', e => {
    setPointer(e); pointer.down = true; canvas.setPointerCapture(e.pointerId);
    if (scene && !(scene.down && scene.down(pointer.x, pointer.y))) tapFeedback(pointer.x, pointer.y);
  });
  canvas.addEventListener('pointermove', e => { setPointer(e); if (scene && scene.move) scene.move(pointer.x, pointer.y); });
  const release = e => { setPointer(e); pointer.down = false; if (scene && scene.up) scene.up(pointer.x, pointer.y); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
}

// every button also pops, puffs and (some) do their job
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; Sound.pop();
  const r = b.getBoundingClientRect(); puff(r.left + r.width / 2, r.top + r.height / 2, '#fff', 6);
});
$('nextBtn').onclick = () => { if (scene.onNext && scene.onNext()) return; go(Math.min(cur + 1, scenes.length - 1)); };
$('resetBtn').onclick = () => scene.onReset && scene.onReset();
$('fastBtn').onclick = () => scene.onFast && scene.onFast();
$('editBtn').onclick = () => scene.onEdit && scene.onEdit();
$('muteBtn').onclick = () => { $('muteBtn').innerHTML = Sound.toggle() ? ICON.off : ICON.on; };

function frame() {
  const dt = Math.min(0.05, app.ticker.deltaMS / 1000); time += dt;
  if (scene && scene.update) scene.update(dt);
  updateParts(dt);
  g.begin(); drawBg(g, W, H, time); if (scene) scene.draw(g, time); drawParts(g);
}

// boot: Pixi app first, then the first scene
async function boot() {
  app = new Application();
  await app.init({ resizeTo: window, background: '#4fb3ff', antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true });
  canvas = app.canvas; canvas.id = 'stage'; document.body.prepend(canvas);
  const layer = new Container(); app.stage.addChild(layer); g = new Gfx(layer);
  iconLayer = new Container(); iconGfx = new Gfx(iconLayer);
  window.addEventListener('resize', resize);
  resize(); bindInput(); buildDots();
  $('muteBtn').innerHTML = Sound.isMuted() ? ICON.off : ICON.on;
  $('startBtn').innerHTML = ICON.play; $('resetBtn').innerHTML = ICON.reset; $('editBtn').innerHTML = ICON.edit; UI.fastIcon(false);
  go(0, true); app.ticker.add(frame);
  $('startBtn').onclick = () => { Sound.init(); $('start').classList.add('gone'); };
  $('muteBtn').addEventListener('pointerdown', () => Sound.init());
}
boot();
