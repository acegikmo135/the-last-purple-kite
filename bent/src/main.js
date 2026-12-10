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
import { Model, TARGETS, makeProblem, match, bestLine, Trainer, strokeToProblem, clamp, lsAmounts, condAmount, bestHinge, planNeurons } from './model.js';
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
  keep: null, tw: [], lastAct: 0, pulse: false, glow: -1, goal: 95, done: false, bends: 8, shownMatch: -1,
};
const dpr2 = () => Math.min(window.devicePixelRatio || 1, 2);
const live = t => { $('live').textContent = t; };

// ---------------------------------------------------------------- tiny ui helpers
const TOOLS = ['bestBtn', 'addBtn', 'tuneBtn', 'flipBtn', 'delBtn', 'buildBtn', 'learnBtn', 'resetBtn', 'bendsCtl', 'zigBtn', 'randBtn', 'saveBtn', 'codeBtn', 'wCtl', 'bCtl'];
function caption(text, hint) {
  const c = $('caption'); if (c.textContent !== text) { c.textContent = text; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); live(text + (hint ? '. ' + hint : '')); }
  if (hint !== undefined) $('hint').textContent = hint;
}
function layout(cfg) {
  for (const id of TOOLS) { const el = $(id); el.style.display = cfg.tools.includes(id) ? (id.endsWith('Ctl') ? 'flex' : 'inline-flex') : 'none'; }
  $('readout').style.display = 'flex'; $('readout').classList.toggle('off', cfg.readout === false); $('spark').style.display = cfg.spark ? 'block' : 'none';
  $('drawHint').style.display = cfg.drawing && !S.stroke && !S.userDrew ? 'block' : 'none';
  $('formula').hidden = !cfg.formula; $('netNote').textContent = cfg.note || '';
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
    html = '<span class="c">// learning, in plain words</span>\n<span class="k">repeat</span> many times:\n  measure the gap to the target\n  <span class="k">for each</span> knob (w, b, v of every neuron):\n    which way makes the gap smaller?\n    nudge it a tiny bit that way';
  } else {
    const n = S.model.ns[S.sel], num = x => (x < 0 ? '' : '+') + x.toFixed(2);
    const live = n ? `w = ${n.s > 0 ? '+1' : '-1'}    b = ${num(-n.s * n.p)}    v = ${num(n.v)}` : null;
    html = '<span class="c">// one neuron: multiply, add, cut off the negatives</span>\n' + N2 + 'neuron(x)' + E + ' = max(0, w * x + b)\n' + N2 + 'bend(x)' + E + '   = v * neuron(x)\n' + (live ? '<span class="hl">' + live + '</span>\n' : '') +
      '\n<span class="c">// the whole network</span>\n' + N2 + 'y' + E + ' = line(x) + bend1(x) + bend2(x) + ...';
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
const tipD = n => Math.min(0.4, Math.max(0.12, n.s > 0 ? 1 - n.p : n.p + 1));          // how far along the bend the orange dot sits
function setProblem(prob) { S.prob = prob; }
function startTraining(opts = {}) { S.trainer = new Trainer(S.model, S.prob, { lrV: 0.08, lrP: 0.008 }); S.learning = true; S.steps = 0; S.hist = []; S.fast = opts.fast; }

// ---------------------------------------------------------------- scenes
// the four steps of the neuron machine (scene 2)
const NZ = [
  { cap: 'Meet the neuron', hint: 'A number goes in, a number comes out. For now it just copies it.', btn: 'Multiply it' },
  { cap: 'Step 1: multiply', hint: 'It multiplies by a weight, w. Drag w and watch the line tilt.', btn: 'Add a bias' },
  { cap: 'Step 2: add', hint: 'Then it adds a bias, b. Drag b and the line slides up and down.', btn: 'Cut the negatives' },
  { cap: 'Step 3: cut off the negatives', hint: 'Anything below zero becomes zero. That one rule makes the bend.', btn: 'Next' },
];
const sgn = (n, d = 2) => (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const scenes = [
  { // 1. a straight line cannot copy a wave
    name: 'line', cfg: { tools: ['bestBtn'], net: null, code: false },
    enter() {
      S.prob = makeProblem(TARGETS.wave); S.model = new Model(); S.model.setLineEnds(0.6, 0.25); S.sel = -1; this.moves = 0; this.revealed = false; this.touched = false; this.best = Math.round(match(Object.assign(new Model(), bestLine(S.prob)), S.prob)); S.goal = 101; S.pulse = true;
      caption('Copy the wave with one straight line', 'Drag the two dark dots up or down.');
    },
    reveal() { if (this.revealed) return; this.revealed = true; S.pulse = false; caption(`Even the perfect line scores only ${this.best}%`, 'A straight line can never bend. So what can?'); showNext(); },
    update() { if (S.time > 25) this.reveal(); },
    lineDragEnd() { if (++this.moves >= 4) this.reveal(); },
    guide() { if (this.touched || this.revealed) return null; const yl = S.model.lineEnds()[0]; return { coach: { from: { x: -1, y: yl }, to: { x: -1, y: yl > 0 ? yl - 0.7 : yl + 0.7 } } }; },
    handles: { line: true, bend: false },
  },
  { // 2. what is a neuron?  build one, one operation at a time
    name: 'neuron', custom: true, cfg: { tools: ['wCtl', 'bCtl'], net: null, code: false, readout: false, formula: true },
    enter() {
      S.nz = { step: 0, w: 1, b: 0, x: 0 }; $('wRange').value = 1; $('bRange').value = 0; paintAll(); $('wVal').textContent = '1.0'; $('bVal').textContent = '0.0'; this.setStep(0);
    },
    setStep(n) {
      S.nz.step = n; this.moved = false; this.ready = false; this.t0 = S.time; caption(NZ[n].cap, NZ[n].hint);
      $('wCtl').style.display = n >= 1 ? 'flex' : 'none'; $('bCtl').style.display = n >= 2 ? 'flex' : 'none'; $('nextBtn').style.display = 'none';
      if (n === 0) { showNext(NZ[0].btn, true); this.ready = true; }
    },
    advance() { if (S.nz.step >= 3) return false; sound.step(S.nz.step + 1); this.setStep(S.nz.step + 1); return true; },
    update() {
      S.nz.x = Math.sin(S.time * 0.8) * 0.92;
      if (this.ready || S.nz.step === 0) return;
      if (this.moved || S.time - this.t0 > 7) {
        this.ready = true;
        if (S.nz.step < 3) showNext(NZ[S.nz.step].btn, true);
        else { caption('That is a neuron. Its picture is a bend.', 'Add lines without the cut and you only get a line. The cut lets many make a curve.'); showNext('Next'); }
      }
    },
    draw() {
      const z = S.nz, v = z.x * z.w + z.b; plot.drawNeuron({ step: z.step, w: z.w, b: z.b, x: z.x, time: S.time });
      const A = sgn(z.x), W = sgn(z.w), B = (z.b < 0 ? '− ' : '+ ') + Math.abs(z.b).toFixed(2);
      const sym = ['out = x', 'out = w × x', 'out = w × x + b', 'out = max(0, w × x + b)'][z.step];
      const num = [`${A}  →  ${A}`, `${A} × ${W} = ${sgn(z.x * z.w)}`, `${A} × ${W} ${B} = ${sgn(v)}`, `max(0, ${sgn(v)}) = ${sgn(Math.max(0, v))}`][z.step];
      const html = `<span class="sym">${sym}</span><span class="num">${num}</span>`; const f = $('formula'); if (f.dataset.h !== html) { f.innerHTML = html; f.dataset.h = html; }
    },
    handles: null,
  },
  { // 3. one neuron: make a corner out of a flat line
    name: 'one', cfg: { tools: ['addBtn', 'codeBtn'], net: 'bend', code: true }, snap: true,
    enter() {
      S.prob = makeProblem(TARGETS.corner); S.model = new Model(); S.model.setLineEnds(0, 0); S.sel = -1; this.done = false; this.touched = false; S.goal = 101; this.ideal = null; this.phase = 0;
      caption('Here is a flat line. Make a corner.', 'Press + Neuron to add one bend.'); $('addBtn').disabled = false;
    },
    add() {
      if (S.model.ns.length) return; S.sel = S.model.add(-0.55, 0.35, 1); this.ideal = bestHinge(S.model, S.prob, 0); this.touched = false; this.phase = 0; $('addBtn').disabled = true; sound.add(0);
      caption('Copy the dotted corner', 'Drag the white dot into its ring.');
    },
    amount() { return lsAmounts(S.model, S.prob)[0]; },
    guide() {
      const n = S.model.ns[0]; if (!n) return null; const out = { labels: true }; if (this.done) return out;
      const hOk = Math.abs(n.p - this.ideal.p) < 0.012;
      if (hOk !== (this.phase === 1) && !S.drag) { this.phase = hOk ? 1 : 0; this.touched = false; caption(hOk ? 'Now make it steeper' : 'Copy the dotted corner', hOk ? 'Pull the orange dot into its ring.' : 'Drag the white dot into its ring.'); }
      if (!hOk) { out.hring = { x: this.ideal.p, y: S.model.f(this.ideal.p) - S.model.bendAt(0, this.ideal.p) }; if (!this.touched) out.coach = { from: { x: n.p, y: S.model.f(n.p) }, to: out.hring }; }
      else { const d = tipD(n), tx = n.p + n.s * d, v = this.amount(); out.ring = { x: tx, y: S.model.f(tx) + (v - n.v) * d, snap: Math.abs(v - n.v) * d < 0.012 }; if (!this.touched && !out.ring.snap) out.coach = { from: { x: tx, y: S.model.f(tx) }, to: out.ring }; }
      return out;
    },
    snapHinge() { const n = S.model.ns[0]; if (Math.abs(n.p - this.ideal.p) < 0.05 && n.p !== this.ideal.p) { n.p = this.ideal.p; sound.step(1); } },
    snapTip() { const n = S.model.ns[0], v = this.amount(); if (Math.abs(v - n.v) * tipD(n) < 0.07 && n.v !== v) { n.v = v; sound.step(1); } },
    update() {
      if (this.done || !S.model.ns.length) return; const m = Math.round(score());
      if (m >= 98) { this.done = true; caption('A perfect corner, from one neuron', 'White dot: where it bends. Orange dot: how steep.'); showNext(); }
      else if (S.time > 100) { this.done = true; caption('Close enough. Let us keep going', 'You can always press Hint.'); showNext(); }
    },
    handles: { line: false, bend: true },
  },
  { // 4. many neurons: each press adds one in a good spot; YOU drag its orange dot into the ring. The ring is the best joint setting.
    name: 'many', cfg: { tools: ['addBtn', 'tuneBtn', 'codeBtn'], net: 'net', code: true, note: 'Each circle is a neuron. Its little picture is the bend it makes.' }, snap: true,
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.model = new Model(); Object.assign(S.model, bestLine(S.prob)); S.sel = -1; this.done = false; S.goal = 75; this.k = 0; this.touched = true;
      this.plan = planNeurons(S.prob, S.model, 8);
      caption('Now add more neurons', 'Press + Neuron, then drag its orange dot into the green ring.'); $('addBtn').disabled = false;
    },
    // put the next neuron in its best spot with no bend yet; the player sets how steep (the ring shows the best amount)
    add(quiet) {
      if (this.k >= 8) return; const q = this.plan[this.k++]; S.sel = S.model.add(q.p, 0, q.s); this.sync(); if (quiet) return;
      sound.add(this.k - 1); S.lastAct = S.time; this.say();
    },
    say() { caption(`Neuron ${this.k}: drag its orange dot into the ring`, 'Every drop in a ring helps. Tap another neuron to tune it too.'); },
    // "Tune all": every neuron at once to its best setting (glides). Same calculation the hint uses.
    tune(cap = true) { const A = this.amounts(), from = S.model.ns.map(q => q.v); tween(1, e => S.model.ns.forEach((q, j) => { q.v = from[j] + (A[j] - from[j]) * e; })); sound.add(2); if (cap) caption('Tuned all of them', 'A calculation did that. In step 6 the computer finds them by trial and error.'); },
    err(i) { const n = S.model.ns[i]; return Math.abs(this.one(i) - n.v) * tipD(n); },
    // after a drop: jump to the next neuron that is still off its ring
    dragEnd(d) {
      if (!d || d.h.kind === 'line' || this.err(S.sel) > 0.015) return; let wi = -1, we = 0.03;
      S.model.ns.forEach((n, i) => { const e = this.err(i); if (e > we) { we = e; wi = i; } });
      if (wi >= 0) { S.sel = wi; caption(`Good. Neuron ${wi + 1} can improve too`, 'Its ring moved. Drag the orange dot into it, or press Tune all.'); }
      else if (this.k < 8) { caption('All set. Add the next neuron', 'Or press Tune all to set every neuron at once.'); $('addBtn').classList.add('flash'); setTimeout(() => $('addBtn').classList.remove('flash'), 2600); }
    },
    sync() { $('addBtn').disabled = this.k >= 8; },
    amounts() { return lsAmounts(S.model, S.prob, 3e-4); },   // the best setting for all neurons at once (a calculation)
    one(i) { return condAmount(S.model, S.prob, i); },      // the best setting for ONE neuron while the others stay (dropping it there never hurts)
    guide() { const n = S.model.ns[S.sel]; if (!n) return { labels: true }; const v = this.one(S.sel), d = tipD(n), tx = n.p + n.s * d; return { labels: true, ring: { x: tx, y: S.model.f(tx) + (v - n.v) * d, snap: Math.abs(v - n.v) * d < 0.015 } }; },
    snapTip(i) { const n = S.model.ns[i], v = this.one(i); if (Math.abs(v - n.v) * tipD(n) < 0.07 && n.v !== v) { n.v = v; sound.step(1); } },
    fitAll(to = 5) { while (this.k < to) this.add(true); this.sync(); this.tune(false); caption(`${this.k} neurons, tuned`, 'Now try dragging one orange dot yourself.'); },
    update() {
      if (this.done || S.tw.length) return; const ns = S.model.ns, m = Math.round(score());
      if (m >= 74) { this.done = true; caption('Smooth. A curve is just bends, added up', 'Every neuron you add makes the copy closer.'); showNext(); }
      else if (S.time > 120 && ns.length >= 3) { this.done = true; caption('Fiddly, right? Let us look inside', `${m}% so far. That is fine.`); showNext(); }
    },
    exit() { S.keep = S.model.clone(); },
    count: () => `Neurons ${S.model.ns.length} of 8`,
    handles: { line: false, bend: true },
  },
  { // 5. look inside: this IS a neural network
    name: 'inside', cfg: { tools: ['buildBtn', 'codeBtn'], net: 'net', code: true, note: 'x goes into every neuron. Each one makes a bend. Add the bends to the line and you get y.' },
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.model = S.keep ? S.keep.clone() : new Model();
      if (!S.keep || S.model.ns.length < 3 || match(S.model, S.prob) < 55) { S.model = Model.evenly(6, bestLine(S.prob)); new Trainer(S.model, S.prob, { lrV: 0.08, lrP: 0.008 }).run(700); }   // not enough of your own: use one that is already trained
      S.model.ns.forEach(n => { n.off = false; }); S.sel = -1; this.toggles = 0; this.done = false; S.goal = 101; S.build = null; this.lastK = -1;
      caption('You just built a neural network', 'Each circle is a neuron. Tap one to switch its bend off.');
    },
    poke() { if (++this.toggles >= 2) this.finish(); },
    finish() { if (this.done) return; this.done = true; caption('A neural network = bends, added up', 'x goes in. Every neuron bends it. y is the sum.'); showNext(); },
    update() {
      if (S.build !== null) {
        S.build += reduce ? 0.2 : 0.016 * 1.6; const k = Math.floor(S.build);
        if (S.build >= S.model.ns.length) { S.build = null; S.glow = -1; this.finish(); } else { S.glow = k; if (k !== this.lastK) { this.lastK = k; caption(`Neuron ${k + 1} of ${S.model.ns.length}`, 'Its bend joins the sum.'); sound.add(k); } }
      }
      if (S.time > 40) this.finish();
    },
    handles: { line: false, bend: false },
  },
  { // 6. the computer learns
    name: 'learn', cfg: { tools: ['learnBtn', 'resetBtn', 'codeBtn'], net: 'net', code: true, spark: true, note: 'Every neuron has knobs: where it bends, which way, how steep.' }, codeKind: 'learn',
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.model = Model.evenly(8, bestLine(S.prob)); S.sel = -1; S.learning = false; S.trainer = null; S.steps = 0; S.hist = []; this.done = false; S.goal = 94;
      $('learnBtn').firstElementChild.textContent = 'Learn'; caption('Who finds all those bends?', 'Last time the game did the sums. A real network finds them by trial and error.');
    },
    update() {
      if (!S.learning || this.done) return;
      S.trainer.run(2); S.steps += 2;
      if (S.steps % 4 === 0) { S.hist.push(score()); if (S.hist.length > 120) S.hist.shift(); sound.learn(score()); }
      if (S.steps === 40) caption('Measure the gap. Nudge every knob to shrink it.', 'Then do it again. And again.');
      if (score() >= 94 || S.steps > 2400) { this.done = true; S.learning = false; $('learnBtn').firstElementChild.textContent = 'Learn'; caption('That is all learning is: tiny nudges', `${S.steps} nudges. Nobody set a single bend by hand.`); showNext(); }
    },
    count: () => `${S.steps} nudges`,
    handles: { line: false, bend: false },
  },
  { // 7. sandbox
    name: 'sandbox', cfg: { tools: ['bendsCtl', 'zigBtn', 'randBtn', 'saveBtn'], net: 'net', code: false, spark: true, drawing: true, note: 'More neurons, more bends, a closer copy.' },
    enter() {
      S.prob = makeProblem(TARGETS.bumpy); S.stroke = null; S.userDrew = false; S.sel = -1; S.goal = 95; this.retrain();
      caption('Draw any curve', 'The neurons will learn to copy it. Then change how many there are.'); showNext('Finish', true); $('nextBtn').classList.remove('pulse');
    },
    retrain() { S.model = Model.evenly(S.bends, bestLine(S.prob)); startTraining({ fast: true }); this.lastCheck = 0; this.lastMatch = 0; this.flat = 0; },
    update() {
      if (!S.learning) return; S.trainer.run(20); S.steps += 20; if (S.steps % 40 === 0) { S.hist.push(score()); if (S.hist.length > 120) S.hist.shift(); sound.learn(score()); }
      if (S.steps - this.lastCheck >= 200) { const m = score(); this.flat = Math.abs(m - this.lastMatch) < 0.12 ? this.flat + 1 : 0; this.lastMatch = m; this.lastCheck = S.steps; }
      if (S.steps > 3000 || this.flat >= 2) { S.learning = false; S.hist.push(score()); }
    },
    count: () => `${S.bends} ${S.bends === 1 ? 'neuron' : 'neurons'}`,
    handles: { line: false, bend: false },
  },
];
const sc = () => scenes[S.i];

async function go(i) {
  if (S.busy) return; S.busy = true;
  const old = sc(); if (old && old.exit) old.exit();
  S.tw = []; closeHint(); S.lastAct = performance.now(); S.i = i; S.time = 0; S.userDrew = false; S.stroke = null; S.learning = false; S.build = null; S.glow = -1; S.drag = null; S.done = false;
  const s = scenes[i]; layout(s.cfg); setDots(i); s.enter(); S.shownMatch = -1; renderCode();
  if (s.name === 'inside' || s.name === 'many' || s.name === 'learn' || s.name === 'sandbox') net.resize();
  S.busy = false;
}
function setDots(cur) { [...$('dots').children].forEach((d, k) => { d.classList.toggle('on', k === cur); d.classList.toggle('done', k < cur); }); }
$('dots').innerHTML = '<i></i>'.repeat(scenes.length);

// ---------------------------------------------------------------- buttons
$('startBtn').onclick = () => { sound.start(); const s = $('start'); s.classList.add('gone'); setTimeout(() => { s.hidden = true; }, 650); go(0); };
$('nextBtn').onclick = () => { sound.tap(); const cur = sc(); if (cur.advance && cur.advance()) return; if (S.i >= scenes.length - 1 || scenes[S.i].name === 'sandbox') { $('end').hidden = false; $('end').classList.remove('gone'); sound.win(); live('The end.'); return; } sound.whoosh(); go(S.i + 1); };
$('againBtn').onclick = () => { $('end').hidden = true; go(0); };
$('sandBtn').onclick = () => { $('end').hidden = true; go(scenes.findIndex(q => q.name === 'sandbox')); };
$('addBtn').onclick = () => { sound.start(); const s = sc(); if (s.add) s.add(); };
$('tuneBtn').onclick = () => { sound.start(); const s = sc(); if (s.tune && S.model.ns.length) s.tune(); };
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
const paint = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'), paintRange = () => paint(range);
function paintAll() { ['bendsRange', 'wRange', 'bRange'].forEach(i => paint($(i))); }
for (const [id, key, val] of [['wRange', 'w', 'wVal'], ['bRange', 'b', 'bVal']]) {
  $(id).oninput = e => { const r = e.target, v = +r.value; S.nz[key] = v; $(val).textContent = v.toFixed(1); paint(r); const q = sc(); if (q.name === 'neuron') q.moved = true; sound.slide((v - r.min) / (r.max - r.min)); };
}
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
  g.fillStyle = '#e4572e'; g.font = '600 46px ' + F; g.fillText(`${S.bends} neurons · ${Math.round(score())}% match`, W / 2, 1200); g.fillStyle = '#5d6872'; g.font = '500 30px ' + F; g.fillText('A Neural Network Is Just Bent Lines', W / 2, 1260);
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
  if (!best) return; plot.c.setPointerCapture(e.pointerId); s.touched = true;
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
  const q = sc(); if (q.snap) { if (d.h.kind === 'hinge' && q.snapHinge) q.snapHinge(d.h.i); else if (d.h.kind === 'tip' && q.snapTip) q.snapTip(d.h.i); }
  sound.drag(score() / 100);
});
const lift = () => {
  if (S.stroke) {
    const p = strokeToProblem(S.stroke); S.stroke = null;
    if (p) { S.prob = p; sc().retrain(); caption('Draw any curve', 'Now try more or fewer bends.'); } else { caption('Draw any curve', 'Draw across more of the chart.'); S.userDrew = false; $('drawHint').style.display = 'block'; }
    return;
  }
  const d = S.drag; S.drag = null; if (d && d.moved && d.h.kind === 'line' && sc().lineDragEnd) sc().lineDragEnd(); if (d && d.moved && sc().dragEnd) sc().dragEnd(d);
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
  if (e.key === ']' || e.key === '[') { k = (k + (e.key === ']' ? 1 : ids.length - 1)) % ids.length; S.kbd = k; if (ids[k][0] === 'B') S.sel = +ids.slice(k, k + 1)[0].slice(1); live(ids[k][0] === 'L' ? 'Line end ' + (+ids[k][1] + 1) : 'Neuron ' + (+ids[k].slice(1) + 1)); e.preventDefault(); return; }
  const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (!dx && !dy) return; e.preventDefault(); S.kbd = k;
  const id = ids[k], step = 0.04;
  if (id[0] === 'L') { const [yl, yr] = m.lineEnds(); id === 'L0' ? m.setLineEnds(yl + dy * step, yr) : m.setLineEnds(yl, yr + dy * step); }
  else { const n = m.ns[+id.slice(1)]; S.sel = +id.slice(1); n.p = clamp(n.p + dx * step, -0.95, 0.95); n.v = clamp(n.v + dy * 0.15, -9, 9); }
  const q = sc(); if (q.lineDragEnd && id[0] === 'L') { S.kbdMoves = (S.kbdMoves || 0) + 1; if (S.kbdMoves % 3 === 0) q.lineDragEnd(); }
});


// ---------------------------------------------------------------- tweens (used by the "Show me" and "Do it for me" hints)
function tween(dur, fn, done) { S.tw.push({ t: 0, dur, fn, done }); }
function stepTweens(dt) {
  for (const w of S.tw) { w.t += dt / w.dur; const t = Math.min(1, w.t); w.fn(t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2); }
  const fin = S.tw.filter(w => w.t >= 1); S.tw = S.tw.filter(w => w.t < 1); fin.forEach(w => w.done && w.done());
}
const setRange = (id, v) => { const r = $(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); };

// ---------------------------------------------------------------- the Hint button: what to do, a demo, or "just do it"
const HINTS = {
  line: () => ({
    text: 'Drag the two dark dots up or down to tilt the orange line so it follows the wave. You will not get it perfect, because a straight line cannot bend. That is the whole point of this step.',
    show: () => { sc().touched = true; $('bestBtn').click(); }, showLabel: 'Show the best line', doit: () => { sc().touched = true; $('bestBtn').click(); },
  }),
  neuron: () => {
    const z = S.nz.step, T = [
      'A neuron is a tiny machine. A number goes in, a number comes out. Press the button to open it up and see what it does to the number.',
      'w is the weight. The neuron multiplies every number by w. Drag the Weight slider: a bigger w makes a steeper line, and a negative w flips it upside down.',
      'b is the bias. The neuron adds b to the result. Drag the Bias slider: the whole line slides up or down.',
      'The cut: anything below zero becomes zero. A flat part, then a slope: that is one bend. Drag the sliders and watch where the corner moves. When you are ready, press Next.'][z];
    return {
      text: T,
      show: z === 0 ? null : () => { const id = z >= 2 ? 'bRange' : 'wRange', seq = z >= 2 ? [0.5, -0.5, 0] : [1.8, -1.2, 1.2]; let k = 0; const go1 = () => { if (k >= seq.length) return; const r = $(id), a = +r.value, b = seq[k++]; tween(0.8, e => setRange(id, a + (b - a) * e), go1); }; go1(); },
      doit: () => { if (z === 3 || z === 0) { $('nextBtn').click(); return; } const id = z === 1 ? 'wRange' : 'bRange', to = z === 1 ? 1.6 : -0.3, a = +$(id).value; tween(0.7, e => setRange(id, a + (to - a) * e), () => $('nextBtn').click()); },
    };
  },
  one: () => {
    const s = sc(), n = S.model.ns[0];
    if (!n) return { text: 'Press the + Neuron button. It adds one neuron, which is one bend, on top of the flat line.', show: () => { $('addBtn').classList.add('flash'); setTimeout(() => $('addBtn').classList.remove('flash'), 2600); }, showLabel: 'Point at it', doit: () => s.add() };
    return {
      text: 'A neuron has two controls. WHERE it bends: slide the white dot left or right. HOW STEEP it bends: pull the orange dot up or down. Each one has a green ring. Drag the dot into its ring and it is set perfectly.',
      show: () => { s.touched = false; }, doit: () => { s.touched = true; const p0 = n.p; tween(0.7, e => { n.p = p0 + (s.ideal.p - p0) * e; }, () => { const v0 = n.v, v1 = s.amount(); tween(0.7, e => { n.v = v0 + (v1 - v0) * e; }); }); },
    };
  },
  many: () => {
    const s = sc();
    return {
      text: 'Press + Neuron. It appears in a smart spot but with no bend yet. Drag its orange dot into the green ring: that is its best steepness, and dropping it there always helps. Tap any neuron to tune it too. Tune all sets every neuron at once. About five neurons reach 75%.',
      show: () => { $('addBtn').classList.add('flash'); setTimeout(() => $('addBtn').classList.remove('flash'), 2600); }, showLabel: 'Point at the button', doit: () => s.fitAll(5),
    };
  },
  inside: () => ({
    text: 'Each circle below is one neuron, drawn as the bend it makes. Tap a circle to switch that neuron off and watch the curve change. Press "Build it up" to see the neurons added one at a time.',
    show: () => $('buildBtn').click(), showLabel: 'Build it up', doit: () => $('buildBtn').click(),
  }),
  learn: () => ({
    text: 'So far you turned the knobs by hand. A computer does it by itself: it measures how far off the curve is, nudges every knob a tiny bit to shrink that gap, and repeats. Press Learn and watch the match climb.',
    show: () => { if (!S.learning) $('learnBtn').click(); }, showLabel: 'Press Learn for me', doit: () => { if (!S.learning) $('learnBtn').click(); },
  }),
  sandbox: () => ({
    text: 'Draw any shape on the chart with your finger or mouse. The neurons will learn to copy it. Then drag the Neurons slider: with only a few neurons the copy is rough, with many it is smooth.',
    show: () => { const pts = Array.from({ length: 48 }, (_, i) => { const x = -0.92 + (1.84 * i) / 47; return { x, y: 0.62 * Math.sin(6.2 * x + 0.5) * (1 - 0.35 * Math.abs(x)) }; }); S.userDrew = true; $('drawHint').style.display = 'none'; tween(1.4, e => { S.stroke = pts.slice(0, Math.max(2, Math.floor(e * pts.length))); }, () => lift()); },
    showLabel: 'Draw one for me', doit: () => $('zigBtn').click(),
  }),
};
const hintBtn = $('hintBtn'), hintCard = $('hintCard');
const hintFor = () => { const s = sc(); return s && HINTS[s.name] ? HINTS[s.name]() : null; };
function openHint() {
  const h = hintFor(); if (!h) return; $('hintText').textContent = h.text; live(h.text);
  $('hintShow').style.display = h.show ? 'inline-flex' : 'none'; $('hintShow').firstElementChild.textContent = h.showLabel || 'Show me';
  $('hintDo').style.display = h.doit ? 'inline-flex' : 'none'; hintCard.hidden = false; hintBtn.setAttribute('aria-expanded', 'true'); hintBtn.classList.remove('nudge');
}
function closeHint() { hintCard.hidden = true; hintBtn.setAttribute('aria-expanded', 'false'); }
hintBtn.onclick = () => { sound.start(); sound.tap(); hintCard.hidden ? openHint() : closeHint(); };
$('hintClose').onclick = () => { sound.tap(); closeHint(); };
$('hintShow').onclick = () => { closeHint(); sound.tap(); const h = hintFor(); if (h && h.show) h.show(); };
$('hintDo').onclick = () => { closeHint(); sound.tap(); const h = hintFor(); if (h && h.doit) h.doit(); };
// if nobody has touched anything for a while, the Hint button starts to breathe
addEventListener('pointerdown', () => { S.lastAct = performance.now(); hintBtn.classList.remove('nudge'); }, true);
addEventListener('keydown', () => { S.lastAct = performance.now(); }, true);

// ---------------------------------------------------------------- the loop
let last = performance.now(), prevSel = -2;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; const s = sc(); if (!s) return;
  S.time += dt; stepTweens(dt);
  if (S.i >= 0 && hintCard.hidden && performance.now() - S.lastAct > 18000 && $('nextBtn').style.display === 'none') hintBtn.classList.add('nudge');
  if (S.tween) { S.tween.t += dt / 0.7; const t = Math.min(1, S.tween.t), e = 1 - Math.pow(1 - t, 3); S.model.setLineEnds(S.tween.from[0] + (S.tween.to[0] - S.tween.from[0]) * e, S.tween.from[1] + (S.tween.to[1] - S.tween.from[1]) * e); if (t >= 1) { S.tween = null; if (s.reveal) s.reveal(); } }
  if (s.update && !S.drag) s.update(dt);                                   // captions never change under your finger: the chart would jump
  if (s.custom) { s.draw(); return; }
  const vm = viewModel(), m = match(vm, S.prob), good = m >= S.goal - 0.01 && S.goal <= 100;
  const gd = s.guide && !S.stroke ? s.guide() : null;
  plot.draw({ prob: S.prob, model: vm, good, stroke: S.stroke, handles: !!(s.handles && (s.handles.line || s.handles.bend)), ...handleCfg(), time: S.time, pulse: S.pulse, guide: !!gd, labels: !!(gd && gd.labels), ring: gd && gd.ring, hring: gd && gd.hring, coach: gd && !S.drag ? gd.coach : null });
  if (s.cfg.net === 'bend') net.drawExplainer(); else if (s.cfg.net) net.draw(vm, S.sel, { glow: S.glow });
  const r = Math.round(m); if (r !== S.shownMatch) { S.shownMatch = r; $('matchNum').textContent = r; $('matchBar').style.width = r + '%'; }
  $('readout').classList.toggle('good', good); $('count').textContent = s.count ? s.count() : '';
  if (s.cfg.spark) drawSpark($('spark'), S.hist, good);
  if (S.sel !== prevSel || S.drag || S.i >= 0) { prevSel = S.sel; renderCode(); }
}
requestAnimationFrame(frame);

if (params.has('skip')) { $('start').hidden = true; go(Math.min(Math.max(+params.get('scene') || 0, 0), scenes.length - 1)); }
window.__bent = { go, S, scenes, score: () => score(), plot, net, guide: () => { const s = sc(); return s && s.guide ? s.guide() : null; } };
