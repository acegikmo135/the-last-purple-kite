// ---------------------------------------------------------------------------
// main.js - the six short lessons, the input (finger / mouse / keyboard) and the loop.
//
//   1. a straight line can't copy a wave     (the hook: you fail, honestly)
//   2. add ONE bend                           (what a neuron is)
//   3. add MORE bends                         (stack them)
//   4. look inside                            (it's a neural network. switch bends off, build it up)
//   5. let the computer learn                 (tiny nudges downhill)
//   6. sandbox: draw any curve                (payoff)
// ---------------------------------------------------------------------------
import { Model, TARGETS, makeProblem, match, bestLine, suggestBend, Trainer, strokeToProblem, clamp } from './model.js';
import { Plot, drawSpark } from './plot.js';
import { Net } from './net.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const plot = new Plot($('plot')), net = new Net($('net'));

// ---------------------------------------------------------------- state
const S = {
  i: -1, busy: false, time: 0, t0: 0, model: new Model(), prob: makeProblem(TARGETS.wave), sel: -1,
  drag: null, stroke: null, strokeStart: null, trainer: null, learning: false, steps: 0, hist: [], build: null, tween: null,
  keep: null, pulse: false, glow: -1, goal: 95, done: false, bends: 8, shownMatch: -1,
};
const dpr2 = () => Math.min(window.devicePixelRatio || 1, 2);
const live = t => { $('live').textContent = t; };

// ---------------------------------------------------------------- tiny ui helpers
const TOOLS = ['bestBtn', 'addBtn', 'flipBtn', 'delBtn', 'buildBtn', 'learnBtn', 'resetBtn', 'bendsCtl', 'zigBtn', 'randBtn', 'saveBtn', 'codeBtn'];
function caption(text, hint) {
  const c = $('caption'); if (c.textContent !== text) { c.textContent = text; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); live(text + (hint ? '. ' + hint : '')); }
  if (hint !== undefined) $('hint').textContent = hint;
}
function layout(cfg) {
  for (const id of TOOLS) { const el = $(id); el.style.display = cfg.tools.includes(id) ? (id === 'bendsCtl' ? 'flex' : 'inline-flex') : 'none'; }
  $('readout').style.display = cfg.readout === false ? 'none' : 'flex'; $('spark').style.display = cfg.spark ? 'block' : 'none';
  $('drawHint').style.display = cfg.drawing && !S.stroke && !S.userDrew ? 'block' : 'none';
  document.body.classList.toggle('has-net', !!cfg.net); document.body.classList.toggle('has-code', !!cfg.code); document.body.classList.remove('code-open'); $('codeBtn').classList.remove('on');
  $('nextBtn').style.display = 'none'; $('nextBtn').classList.remove('pulse');
  resizeAll();
}
function showNext(label = 'Next', quiet = false) {
  const b = $('nextBtn'); b.querySelector('.t').textContent = label; b.style.display = 'inline-flex'; b.classList.add('pulse'); if (!quiet) sound.win();
}
function resizeAll() { plot.resize(); net.resize(); }
new ResizeObserver(resizeAll).observe($('stage')); new ResizeObserver(() => net.resize()).observe($('net'));
addEventListener('resize', resizeAll);

// the code panel: the real idea, in code, with the numbers of the bend you are holding
const N2 = '<span class="n">'; const E = '</span>';
function renderCode() {
  const sc = scenes[S.i]; if (!sc) return; let html;
  if (sc.codeKind === 'learn') {
    html = '<span class="c">// learning, in plain words</span>\n<span class="k">repeat</span> many times:\n  <span class="k">for each</span> knob (line, bends):\n    ask: "which way is downhill?"\n    nudge it a tiny bit that way';
  } else {
    const n = S.model.ns[S.sel], num = x => (x >= 0 ? '' : '') + x.toFixed(2);
    const live = n ? `bend = ${num(n.v)} * max(0, ${n.s > 0 ? '+1' : '-1'} * (x - ${num(n.p)}))` : null;
    html = '<span class="c">// one bend (= one neuron)</span>\n' + N2 + 'bend(x)' + E + ' = v * max(0, side * (x - where))\n' + (live ? '<span class="hl">' + live + '</span>\n' : '') +
      '\n<span class="c">// the whole curve</span>\n' + N2 + 'y' + E + ' = line(x) + bend1(x) + bend2(x) + ...';
  }
  if ($('code').dataset.h !== html) { $('code').innerHTML = html; $('code').dataset.h = html; }
}
$('codeBtn').onclick = () => { const on = document.body.classList.toggle('code-open'); $('codeBtn').classList.toggle('on', on); renderCode(); };

// ---------------------------------------------------------------- the displayed model (the build-up animation shows a partial one)
function viewModel() {
  if (S.build === null) return S.model;
  const v = S.model.clone(), k = S.build;
  v.ns.forEach((n, i) => { if (i >= Math.ceil(k)) n.off = true; else if (i === Math.floor(k)) n.v *= k - Math.floor(k); });
  return v;
}
const score = () => match(viewModel(), S.prob);
function setProblem(prob) { S.prob = prob; }
function startTraining(opts = {}) { S.trainer = new Trainer(S.model, S.prob, { lrV: 0.08, lrP: 0.008 }); S.learning = true; S.steps = 0; S.hist = []; S.fast = opts.fast; }

// ---------------------------------------------------------------- scenes
const scenes = [
  { // 1. a straight line cannot copy a wave
    name: 'line', cfg: { tools: ['bestBtn'], net: null, code: false },
    enter() {
      S.prob = makeProblem(TARGETS.wave); S.model = new Model(); S.model.setLineEnds(0.6, 0.25); S.sel = -1; this.moves = 0; this.revealed = false; this.best = Math.round(match(Object.assign(new Model(), bestLine(S.prob)), S.prob)); S.goal = 101; S.pulse = true;
      caption('Copy the wave with one straight line', 'Drag the two dark dots.');
    },
    reveal() { if (this.revealed) return; this.revealed = true; S.pulse = false; caption(`Even the perfect line scores only ${this.best}%`, 'A straight line cannot bend.'); showNext(); },
    update() { if (S.time > 25) this.reveal(); },
    lineDragEnd() { if (++this.moves >= 4) this.reveal(); },
    handles: { line: true, bend: false },
  },
  { // 2. one bend
    name: 'one', cfg: { tools: ['addBtn', 'flipBtn', 'codeBtn'], net: 'bend', code: true },
    enter() {
      S.prob = makeProblem(TARGETS.wave); S.model = new Model(); Object.assign(S.model, bestLine(S.prob)); S.sel = -1; this.base = Math.round(score()); this.done = false; S.goal = 101;
      caption('Now add one bend', 'Press + Bend. That is one neuron.'); $('addBtn').disabled = false; $('flipBtn').disabled = true;
    },
    add() { if (S.model.ns.length >= 1) return; const b = suggestBend(S.model, S.prob, 0.15); S.sel = S.model.add(b.p, b.v, b.s); $('addBtn').disabled = true; $('flipBtn').disabled = false; sound.add(0); caption('Now add one bend', 'Slide the white dot. Pull the orange one.'); },
    update() {
      if (this.done || !S.model.ns.length) return; const m = Math.round(score());
      if (m >= this.base + 7 || S.time > 60) { this.done = true; caption(m > this.base ? 'One bend, and it is already closer' : 'Even one bend helps', `${this.base}% to ${m}%`); showNext(); }
    },
    handles: { line: true, bend: true },
  },
  { // 3. more bends
    name: 'many', cfg: { tools: ['addBtn', 'flipBtn', 'delBtn', 'codeBtn'], net: 'net', code: true },
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.model = new Model(); Object.assign(S.model, bestLine(S.prob)); S.sel = -1; this.done = false; S.goal = 75;
      caption('Add more bends', 'Each bend fixes one spot.'); $('addBtn').disabled = false; $('flipBtn').disabled = true; $('delBtn').disabled = true;
    },
    add() { if (S.model.ns.length >= 8) return; const b = suggestBend(S.model, S.prob, 0.15); S.sel = S.model.add(b.p, b.v, b.s); sound.add(S.model.ns.length - 1); this.sync(); },
    sync() { $('addBtn').disabled = S.model.ns.length >= 8; $('flipBtn').disabled = S.sel < 0; $('delBtn').disabled = S.sel < 0; },
    update() {
      if (this.done) return; const m = Math.round(score());
      if (m >= 75) { this.done = true; caption('Smooth. A curve is just bends, added up', `${S.model.ns.length} bends, ${m}% match`); showNext(); }
      else if (S.time > 55 && S.model.ns.length >= 3) { this.done = true; caption('Fiddly, right? Let us look inside', `${m}% so far. That is fine.`); showNext(); }
    },
    exit() { S.keep = S.model.clone(); },
    count: () => `Bends ${S.model.ns.length} of 8`,
    handles: { line: true, bend: true },
  },
  { // 4. look inside
    name: 'inside', cfg: { tools: ['buildBtn', 'codeBtn'], net: 'net', code: true },
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.model = S.keep ? S.keep.clone() : new Model();
      if (!S.keep || S.model.ns.length < 3 || match(S.model, S.prob) < 55) { S.model = Model.evenly(6, bestLine(S.prob)); new Trainer(S.model, S.prob, { lrV: 0.08, lrP: 0.008 }).run(700); }   // not enough of your own: use one that is already trained
      S.model.ns.forEach(n => { n.off = false; }); S.sel = -1; this.toggles = 0; this.done = false; S.goal = 101; S.build = null;
      caption('This is a neural network', 'Tap a bend to switch it off.');
    },
    poke() { if (++this.toggles >= 2) this.finish(); },
    finish() { if (this.done) return; this.done = true; caption('Just bends, added up', 'That is all it is. The rest is scale.'); showNext(); },
    update() { if (S.build !== null) { S.build += reduce ? 0.2 : 0.016 * 1.6; if (S.build >= S.model.ns.length) { S.build = null; S.glow = -1; this.finish(); } else S.glow = Math.floor(S.build); } if (S.time > 40) this.finish(); },
    handles: { line: false, bend: false },
  },
  { // 5. the computer learns
    name: 'learn', cfg: { tools: ['learnBtn', 'resetBtn', 'codeBtn'], net: 'net', code: true, spark: true }, codeKind: 'learn',
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.model = Model.evenly(8, bestLine(S.prob)); S.sel = -1; S.learning = false; S.trainer = null; S.steps = 0; S.hist = []; this.done = false; S.goal = 94;
      $('learnBtn').firstElementChild.textContent = 'Learn'; caption('Now let it learn', 'Press Learn.');
    },
    update() {
      if (!S.learning || this.done) return;
      if (!reduce || true) { S.trainer.run(2); S.steps += 2; }
      if (S.steps % 4 === 0) { S.hist.push(score()); if (S.hist.length > 120) S.hist.shift(); sound.learn(score()); }
      if (S.steps === 40) caption('Nudge every knob a tiny bit downhill', 'Then again. And again.');
      if (score() >= 94 || S.steps > 2400) { this.done = true; S.learning = false; $('learnBtn').firstElementChild.textContent = 'Learn'; caption('That is all learning is: tiny nudges', `${S.steps} of them.`); showNext(); }
    },
    count: () => `${S.steps} nudges`,
    handles: { line: false, bend: false },
  },
  { // 6. sandbox
    name: 'sandbox', cfg: { tools: ['bendsCtl', 'zigBtn', 'randBtn', 'saveBtn'], net: 'net', code: false, spark: true, drawing: true },
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.stroke = null; S.userDrew = false; S.sel = -1; S.goal = 95; this.retrain();
      caption('Draw any curve', 'Then change how many bends it gets.'); showNext('Finish', true); $('nextBtn').classList.remove('pulse');
    },
    retrain() { S.model = Model.evenly(S.bends, bestLine(S.prob)); startTraining({ fast: true }); this.lastCheck = 0; this.lastMatch = 0; this.flat = 0; },
    update() {
      if (!S.learning) return; S.trainer.run(20); S.steps += 20; if (S.steps % 40 === 0) { S.hist.push(score()); if (S.hist.length > 120) S.hist.shift(); sound.learn(score()); }
      if (S.steps - this.lastCheck >= 200) { const m = score(); this.flat = Math.abs(m - this.lastMatch) < 0.12 ? this.flat + 1 : 0; this.lastMatch = m; this.lastCheck = S.steps; }
      if (S.steps > 3000 || this.flat >= 2) { S.learning = false; S.hist.push(score()); }
    },
    count: () => `${S.bends} ${S.bends === 1 ? 'bend' : 'bends'}`,
    handles: { line: false, bend: false },
  },
];
const sc = () => scenes[S.i];

async function go(i) {
  if (S.busy) return; S.busy = true;
  const old = sc(); if (old && old.exit) old.exit();
  S.i = i; S.time = 0; S.userDrew = false; S.stroke = null; S.learning = false; S.build = null; S.glow = -1; S.drag = null; S.done = false;
  const s = scenes[i]; layout(s.cfg); setDots(i); s.enter(); S.shownMatch = -1; renderCode();
  if (s.name === 'inside' || s.name === 'many' || s.name === 'learn' || s.name === 'sandbox') net.resize();
  S.busy = false;
}
function setDots(cur) { [...$('dots').children].forEach((d, k) => { d.classList.toggle('on', k === cur); d.classList.toggle('done', k < cur); }); }
$('dots').innerHTML = '<i></i>'.repeat(scenes.length);

// ---------------------------------------------------------------- buttons
$('startBtn').onclick = () => { sound.start(); const s = $('start'); s.classList.add('gone'); setTimeout(() => { s.hidden = true; }, 650); go(0); };
$('nextBtn').onclick = () => { sound.tap(); if (S.i >= scenes.length - 1 || scenes[S.i].name === 'sandbox') { $('end').hidden = false; $('end').classList.remove('gone'); sound.win(); live('The end.'); return; } go(S.i + 1); };
$('againBtn').onclick = () => { $('end').hidden = true; go(0); };
$('sandBtn').onclick = () => { $('end').hidden = true; go(5); };
$('addBtn').onclick = () => { sound.start(); const s = sc(); if (s.add) s.add(); };
$('flipBtn').onclick = () => { const n = S.model.ns[S.sel]; if (n) { n.s = -n.s; sound.tap(); } };
$('delBtn').onclick = () => { if (S.sel < 0) return; S.model.ns.splice(S.sel, 1); S.sel = -1; sound.off(); const s = sc(); if (s.sync) s.sync(); };
$('bestBtn').onclick = () => {
  sound.tap(); const b = bestLine(S.prob), [yl, yr] = S.model.lineEnds(); S.tween = { t: 0, from: [yl, yr], to: [b.b - b.m, b.b + b.m] };
};
$('buildBtn').onclick = () => { sound.tap(); S.model.ns.forEach(n => { n.off = false; }); S.build = 0; };
$('learnBtn').onclick = () => {
  sound.start(); const s = sc();
  if (S.learning) { S.learning = false; $('learnBtn').firstElementChild.textContent = 'Learn'; return; }
  if (s.done) return; if (!S.trainer || S.trainer.model !== S.model) startTraining(); S.learning = true; $('learnBtn').firstElementChild.textContent = 'Pause';
};
$('resetBtn').onclick = () => { sound.tap(); const s = sc(); if (s.enter) { s.enter(); layout(s.cfg); setDots(S.i); } };
$('muteBtn').onclick = () => { setMuteIcon(sound.toggle()); };
const ICON = { on: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>' };
function setMuteIcon(m) { $('muteBtn').innerHTML = m ? ICON.off : ICON.on; } setMuteIcon(sound.muted);

// sandbox controls
const range = $('bendsRange');
const paintRange = () => range.style.setProperty('--p', ((range.value - range.min) / (range.max - range.min)) * 100 + '%');
range.oninput = () => { S.bends = +range.value; $('bendsVal').textContent = S.bends; paintRange(); clearTimeout(range.t); range.t = setTimeout(() => sc().retrain && sc().retrain(), 120); sound.tap(); };
range.value = S.bends; $('bendsVal').textContent = S.bends; paintRange();
$('zigBtn').onclick = () => { S.prob = makeProblem(TARGETS.zigzag); S.userDrew = true; $('drawHint').style.display = 'none'; sc().retrain(); sound.tap(); };
$('randBtn').onclick = () => {
  const a = () => 0.25 + Math.random() * 0.4, f = () => 2 + Math.random() * 7, ph = () => Math.random() * 6.28, A = [a(), a(), a() * 0.6], F = [f(), f(), f() * 1.5], P = [ph(), ph(), ph()];
  S.prob = makeProblem(x => clamp(A[0] * Math.sin(F[0] * x + P[0]) + A[1] * Math.sin(F[1] * x + P[1]) * 0.6 + A[2] * Math.sin(F[2] * x + P[2]) * 0.3, -1.1, 1.1));
  S.userDrew = true; $('drawHint').style.display = 'none'; sc().retrain(); sound.tap();
};
$('saveBtn').onclick = async () => {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = '"Bricolage Grotesque", system-ui, sans-serif';
  g.fillStyle = '#f4efe6'; g.fillRect(0, 0, W, H); g.fillStyle = '#14202b'; g.textAlign = 'center'; g.font = '700 70px ' + F; g.fillText('My bent lines', W / 2, 120);
  const box = { x: 60, y: 170, w: W - 120, h: 940 }; g.fillStyle = '#fbf8f1'; g.fillRect(box.x, box.y, box.w, box.h);
  const pc = plot.c, k = Math.min(box.w / pc.width, box.h / pc.height); g.drawImage(pc, box.x + (box.w - pc.width * k) / 2, box.y + (box.h - pc.height * k) / 2, pc.width * k, pc.height * k);
  g.fillStyle = '#e4572e'; g.font = '600 46px ' + F; g.fillText(`${S.bends} bends · ${Math.round(score())}% match`, W / 2, 1200); g.fillStyle = '#5d6872'; g.font = '500 30px ' + F; g.fillText('A Neural Network Is Just Bent Lines', W / 2, 1260);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = new File([blob], 'my-bent-lines.png', { type: 'image/png' }); sound.win(); live('Picture saved');
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'My bent lines' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-bent-lines.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

// ---------------------------------------------------------------- touching the chart
const handleCfg = () => { const h = sc() ? sc().handles : null; return { lineHandles: !!(h && h.line), bendHandles: !!(h && h.bend), sel: S.sel }; };
function pos(e) { const r = plot.c.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; }
$('plot').addEventListener('pointerdown', e => {
  sound.start(); const { px, py } = pos(e), s = sc(); if (!s) return;
  if (s.cfg.drawing) { plot.c.setPointerCapture(e.pointerId); S.stroke = [{ x: plot.ix(px), y: plot.iy(py) }]; S.userDrew = true; $('drawHint').style.display = 'none'; S.learning = false; return; }
  const hs = plot.handles(S.model, handleCfg()); let best = null, bd = 1e9; const R = coarse ? 34 : 26;
  for (const h of hs) { const d = Math.hypot(plot.X(h.x) - px, plot.Y(h.y) - py) - (h.kind === 'tip' ? 6 : 0); if (d < R && d < bd) { bd = d; best = h; } }
  if (!best) return; plot.c.setPointerCapture(e.pointerId);
  S.drag = { h: best, offY: best.y - plot.iy(py), offX: best.x - plot.ix(px), moved: false };
  if (best.kind !== 'line') { S.sel = best.i; const q = sc(); if (q.sync) q.sync(); }
  sound.tap();
});
$('plot').addEventListener('pointermove', e => {
  const { px, py } = pos(e);
  if (S.stroke) { const q = { x: plot.ix(px), y: clamp(plot.iy(py), -1.2, 1.2) }; const l = S.stroke[S.stroke.length - 1]; if (Math.hypot(q.x - l.x, q.y - l.y) > 0.004) S.stroke.push(q); return; }
  const d = S.drag; if (!d) return; d.moved = true; const m = S.model, y = plot.iy(py) + d.offY;
  if (d.h.kind === 'line') { const [yl, yr] = m.lineEnds(), v = clamp(y, -1.4, 1.4); d.h.i === 0 ? m.setLineEnds(v, yr) : m.setLineEnds(yl, v); }
  else if (d.h.kind === 'hinge') { m.ns[d.h.i].p = clamp(plot.ix(px) + d.offX, -0.95, 0.95); }
  else { const n = m.ns[d.h.i], room = n.s > 0 ? 1 - n.p : n.p + 1, dd = Math.min(0.4, Math.max(0.12, room)), tx = n.p + n.s * dd; n.v = clamp(n.v + (y - m.f(tx)) / dd, -9, 9); }
  sound.drag(score() / 100);
});
const lift = () => {
  if (S.stroke) {
    const p = strokeToProblem(S.stroke); S.stroke = null;
    if (p) { S.prob = p; sc().retrain(); caption('Draw any curve', 'Now try more or fewer bends.'); } else { caption('Draw any curve', 'Draw across more of the chart.'); S.userDrew = false; $('drawHint').style.display = 'block'; }
    return;
  }
  const d = S.drag; S.drag = null; if (d && d.moved && d.h.kind === 'line' && sc().lineDragEnd) sc().lineDragEnd();
};
$('plot').addEventListener('pointerup', lift); $('plot').addEventListener('pointercancel', lift);
$('net').addEventListener('pointerdown', e => {
  const s = sc(); if (!s || s.name === 'one') return; const r = $('net').getBoundingClientRect(), i = net.hit(e.clientX - r.left, e.clientY - r.top); if (i < 0) return;
  sound.start(); S.sel = i;
  if (s.name === 'inside') { const n = S.model.ns[i]; n.off = !n.off; n.off ? sound.off() : sound.tap(); s.poke(); } else { sound.tap(); if (s.sync) s.sync(); }
});

// keyboard: [ and ] choose a handle, arrows move it
$('plot').addEventListener('keydown', e => {
  const s = sc(); if (!s || !s.handles) return; const cfg = handleCfg(), m = S.model;
  const ids = []; if (cfg.lineHandles) ids.push('L0', 'L1'); if (cfg.bendHandles) m.ns.forEach((n, i) => ids.push('B' + i));
  if (!ids.length) return; let k = S.kbd >= 0 && S.kbd < ids.length ? S.kbd : 0;
  if (e.key === ']' || e.key === '[') { k = (k + (e.key === ']' ? 1 : ids.length - 1)) % ids.length; S.kbd = k; if (ids[k][0] === 'B') S.sel = +ids.slice(k, k + 1)[0].slice(1); live(ids[k][0] === 'L' ? 'Line end ' + (+ids[k][1] + 1) : 'Bend ' + (+ids[k].slice(1) + 1)); e.preventDefault(); return; }
  const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (!dx && !dy) return; e.preventDefault(); S.kbd = k;
  const id = ids[k], step = 0.04;
  if (id[0] === 'L') { const [yl, yr] = m.lineEnds(); id === 'L0' ? m.setLineEnds(yl + dy * step, yr) : m.setLineEnds(yl, yr + dy * step); }
  else { const n = m.ns[+id.slice(1)]; S.sel = +id.slice(1); n.p = clamp(n.p + dx * step, -0.95, 0.95); n.v = clamp(n.v + dy * 0.15, -9, 9); }
  const q = sc(); if (q.lineDragEnd && id[0] === 'L') { S.kbdMoves = (S.kbdMoves || 0) + 1; if (S.kbdMoves % 3 === 0) q.lineDragEnd(); }
});

// ---------------------------------------------------------------- the loop
let last = performance.now(), prevSel = -2;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; const s = sc(); if (!s) return;
  S.time += dt;
  if (S.tween) { S.tween.t += dt / 0.7; const t = Math.min(1, S.tween.t), e = 1 - Math.pow(1 - t, 3); S.model.setLineEnds(S.tween.from[0] + (S.tween.to[0] - S.tween.from[0]) * e, S.tween.from[1] + (S.tween.to[1] - S.tween.from[1]) * e); if (t >= 1) { S.tween = null; if (s.reveal) s.reveal(); } }
  if (s.update) s.update(dt);
  const vm = viewModel(), m = match(vm, S.prob), good = m >= S.goal - 0.01 && S.goal <= 100;
  plot.draw({ prob: S.prob, model: vm, good, stroke: S.stroke, handles: !!(s.handles && (s.handles.line || s.handles.bend)), ...handleCfg(), time: S.time, pulse: S.pulse });
  if (s.cfg.net === 'bend') net.drawExplainer(); else if (s.cfg.net) net.draw(vm, S.sel, { glow: S.glow });
  const r = Math.round(m); if (r !== S.shownMatch) { S.shownMatch = r; $('matchNum').textContent = r; $('matchBar').style.width = r + '%'; }
  $('readout').classList.toggle('good', good); $('count').textContent = s.count ? s.count() : '';
  if (s.cfg.spark) drawSpark($('spark'), S.hist, good);
  if (S.sel !== prevSel || S.drag || S.i >= 0) { prevSel = S.sel; renderCode(); }
}
requestAnimationFrame(frame);

if (params.has('skip')) { $('start').hidden = true; go(Math.min(Math.max(+params.get('scene') || 0, 0), scenes.length - 1)); }
window.__bent = { go, S, scenes, score: () => score(), plot, net };
