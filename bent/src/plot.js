// ---------------------------------------------------------------------------
// plot.js - draws the chart: the curve to copy, your curve, and the handles you drag.
// Data space: x from -1 to 1, y from -1.25 to 1.25.
// ---------------------------------------------------------------------------
import { vertexXs } from './model.js';
const TAU = Math.PI * 2;
export const COL = { ink: '#14202b', accent: '#e4572e', good: '#1f9e8f', band: '#ddd4c0', grid: '#e9e2d2', muted: '#5d6872' };
export const YMAX = 1.25;

export class Plot {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.W = 0; this.H = 0; this.dpr = 1; this.pad = { l: 30, r: 30, t: 20, b: 20 }; }
  resize() {
    const r = this.c.getBoundingClientRect(); this.dpr = Math.min(window.devicePixelRatio || 1, 2); this.W = r.width; this.H = r.height;
    this.c.width = Math.round(r.width * this.dpr); this.c.height = Math.round(r.height * this.dpr);
  }
  X(x) { return this.pad.l + ((x + 1) / 2) * (this.W - this.pad.l - this.pad.r); }
  Y(y) { return this.pad.t + ((YMAX - y) / (2 * YMAX)) * (this.H - this.pad.t - this.pad.b); }
  ix(px) { return ((px - this.pad.l) / (this.W - this.pad.l - this.pad.r)) * 2 - 1; }
  iy(py) { return YMAX - ((py - this.pad.t) / (this.H - this.pad.t - this.pad.b)) * 2 * YMAX; }

  // where the draggable things are (data space). used both for drawing and for touch hit-testing.
  handles(model, o) {
    const hs = [];
    if (o.lineHandles) { const [yl, yr] = model.lineEnds(); hs.push({ kind: 'line', i: 0, x: -1, y: yl }, { kind: 'line', i: 1, x: 1, y: yr }); }
    if (o.vertexHandles) {                                            // corners: every place where the curve bends, plus its two ends
      const { order, xs } = vertexXs(model); hs.push({ kind: 'vertex', i: -1, x: -1, y: model.f(-1) }); order.forEach(i => hs.push({ kind: 'vertex', i, x: model.ns[i].p, y: model.f(model.ns[i].p) })); hs.push({ kind: 'vertex', i: -2, x: 1, y: model.f(1) });
    }
    if (o.bendHandles) {
      model.ns.forEach((n, i) => { if (!n.off) hs.push({ kind: 'hinge', i, x: n.p, y: model.f(n.p) }); });
      const n = model.ns[o.sel];
      if (n && !n.off) { const room = n.s > 0 ? 1 - n.p : n.p + 1, d = Math.min(0.4, Math.max(0.12, room)), tx = n.p + n.s * d; hs.push({ kind: 'tip', i: o.sel, x: tx, y: model.f(tx), d }); }
    }
    return hs;
  }

  draw(s) {
    const { g, dpr, W, H } = this; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    this._grid();
    if (s.prob) this._target(s.prob);
    if (s.model && s.prob) this._gap(s.model, s.prob);
    if (s.model) this._curve(s.model, s.good);
    if (s.stroke && s.stroke.length > 1) this._stroke(s.stroke);
    if (s.model && s.handles) this._handles(s);
    if (s.guide) this._guide(s);
  }

  // scene 2: the neuron machine. The curve is what the neuron does to every number x; the dot is one number going through it.
  drawNeuron(s) {
    const { g, dpr, W, H } = this; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); this._grid();
    const { step, w, b, x: px } = s, F = [x => x, x => w * x, x => w * x + b, x => Math.max(0, w * x + b)][step], before = [null, x => x, x => w * x, x => w * x + b][step];
    const xs = []; for (let i = 0; i <= 200; i++) xs.push(-1 + (2 * i) / 200); if (step === 3 && w !== 0) { const k = -b / w; if (k > -1 && k < 1) xs.push(k); } xs.sort((a, c) => a - c);
    g.save(); g.beginPath(); g.rect(this.X(-1) - 4, this.Y(YMAX), this.X(1) - this.X(-1) + 8, this.Y(-YMAX) - this.Y(YMAX)); g.clip(); g.lineJoin = 'round'; g.lineCap = 'round';
    if (before) { this._path(xs, before); g.strokeStyle = COL.muted; g.globalAlpha = 0.5; g.lineWidth = 2; g.setLineDash([3, 6]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    if (step === 3) { g.strokeStyle = COL.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(this.X(-1), this.Y(0)); g.lineTo(this.X(1), this.Y(0)); g.stroke(); }
    this._path(xs, F); g.strokeStyle = step === 3 ? COL.accent : COL.ink; g.lineWidth = 5; g.stroke();
    const out = F(px), v = w * px + b;
    g.setLineDash([3, 5]); g.strokeStyle = COL.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.X(px), this.Y(0)); g.lineTo(this.X(px), this.Y(Math.max(-YMAX, Math.min(YMAX, out)))); g.stroke(); g.setLineDash([]);
    if (step === 3 && v < 0) { g.strokeStyle = COL.accent; g.globalAlpha = 0.6; g.lineWidth = 2; g.beginPath(); g.moveTo(this.X(px), this.Y(Math.max(-YMAX, v))); g.lineTo(this.X(px), this.Y(0)); g.stroke(); g.globalAlpha = 1; }   // the part that gets cut off
    g.fillStyle = COL.ink; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(this.X(px), this.Y(0), 7, 0, TAU); g.fill(); g.stroke();                                              // the number going in
    g.fillStyle = COL.accent; g.beginPath(); g.arc(this.X(px), this.Y(Math.max(-YMAX, Math.min(YMAX, out))), 10, 0, TAU); g.fill(); g.stroke();                                             // the number coming out
    g.restore();
    g.fillStyle = COL.muted; g.font = '600 13px "Bricolage Grotesque", system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('in', this.X(1), this.Y(0) + 16); g.textAlign = 'left'; g.fillText('out', this.X(0) + 7, this.Y(YMAX) + 12);
  }

  // a small dark label next to a handle ("pull", "slide"), kept inside the chart
  _pill(x, y, text) {
    const { g } = this; g.font = '700 12.5px "Bricolage Grotesque", system-ui, sans-serif'; const w = g.measureText(text).width + 18, h = 22;
    const cx = Math.max(w / 2 + 4, Math.min(this.W - w / 2 - 4, x)), cy = Math.max(h / 2 + 4, Math.min(this.H - h / 2 - 4, y));
    g.fillStyle = 'rgba(20,32,43,.92)'; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, 11); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cx, cy + 0.5); g.textBaseline = 'alphabetic';
  }
  // rings = "put it here". A coach finger shows the drag.
  _guide(s) {
    const { g } = this, t = s.time || 0;
    const ring = (r, label) => {
      const px = this.X(r.x), py = this.Y(r.y), pulse = 1 + 0.12 * Math.sin(t * 5);
      g.lineWidth = 3; g.strokeStyle = COL.good; g.fillStyle = 'rgba(31,158,143,.16)';
      if (r.snap) { g.fillStyle = COL.good; g.beginPath(); g.arc(px, py, 14, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(px - 5, py); g.lineTo(px - 1, py + 4); g.lineTo(px + 6, py - 4); g.stroke(); return; }
      g.setLineDash([5, 5]); g.beginPath(); g.arc(px, py, 19 * pulse, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]);
      g.fillStyle = COL.good; g.beginPath(); g.arc(px, py, 3.5, 0, TAU); g.fill();
    };
    if (s.hring) ring(s.hring); if (s.ring) ring(s.ring); if (s.rings) for (const r of s.rings) ring(r);
    const c = s.coach; if (c) {                                             // finger: slides from a handle to its ring, again and again
      const k = (t * 0.55) % 1, e = k < 0.15 ? 0 : k > 0.8 ? 1 : (k - 0.15) / 0.65, ee = e * e * (3 - 2 * e);
      const fx = this.X(c.from.x + (c.to.x - c.from.x) * ee), fy = this.Y(c.from.y + (c.to.y - c.from.y) * ee);
      g.setLineDash([2, 7]); g.strokeStyle = 'rgba(20,32,43,.55)'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(this.X(c.from.x), this.Y(c.from.y)); g.lineTo(fx, fy); g.stroke(); g.setLineDash([]);
      const a = k > 0.9 ? Math.max(0, (1 - k) * 10) : 1; g.globalAlpha = a;
      g.fillStyle = 'rgba(20,32,43,.28)'; g.beginPath(); g.arc(fx, fy + 4, 22, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = COL.ink; g.lineWidth = 2.5; g.beginPath(); g.arc(fx, fy, 17, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = COL.ink; g.beginPath(); g.arc(fx, fy, 4.5, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
  }

  _grid() {
    const { g } = this; g.strokeStyle = COL.grid; g.lineWidth = 1;
    for (const y of [-1, -0.5, 0.5, 1]) { g.beginPath(); g.moveTo(this.X(-1), this.Y(y)); g.lineTo(this.X(1), this.Y(y)); g.stroke(); }
    for (const x of [-1, -0.5, 0.5, 1]) { g.beginPath(); g.moveTo(this.X(x), this.Y(-YMAX)); g.lineTo(this.X(x), this.Y(YMAX)); g.stroke(); }
    g.strokeStyle = '#d3c9b2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.X(-1), this.Y(0)); g.lineTo(this.X(1), this.Y(0)); g.moveTo(this.X(0), this.Y(-YMAX)); g.lineTo(this.X(0), this.Y(YMAX)); g.stroke();
  }
  _path(xs, fn) { const { g } = this; g.beginPath(); xs.forEach((x, i) => { const px = this.X(x), py = this.Y(fn(x, i)); i ? g.lineTo(px, py) : g.moveTo(px, py); }); }

  // the curve to copy: a wide pale "road" with a thin dark centre line
  _target(prob) {
    const { g } = this; g.lineJoin = 'round'; g.lineCap = 'round';
    this._path(prob.xs, (x, i) => prob.ts[i]); g.strokeStyle = COL.band; g.lineWidth = 16; g.stroke();
    this._path(prob.xs, (x, i) => prob.ts[i]); g.strokeStyle = COL.ink; g.lineWidth = 2; g.setLineDash([2, 6]); g.stroke(); g.setLineDash([]);
  }
  // the gap between your curve and the target, shaded: this is what "error" looks like
  _gap(model, prob) {
    const { g } = this, n = prob.xs.length; g.beginPath();
    for (let i = 0; i < n; i++) { const px = this.X(prob.xs[i]), py = this.Y(model.f(prob.xs[i])); i ? g.lineTo(px, py) : g.moveTo(px, py); }
    for (let i = n - 1; i >= 0; i--) g.lineTo(this.X(prob.xs[i]), this.Y(prob.ts[i]));
    g.closePath(); g.fillStyle = 'rgba(228,87,46,0.16)'; g.fill();
  }
  _curve(model, good) {
    const { g } = this, xs = []; for (let i = 0; i <= 160; i++) xs.push(-1 + (2 * i) / 160);
    // add the exact kink positions so corners stay sharp
    for (const n of model.ns) if (!n.off) xs.push(n.p); xs.sort((a, b) => a - b);
    g.lineJoin = 'round'; g.lineCap = 'round'; this._path(xs, x => model.f(x)); g.strokeStyle = good ? COL.good : COL.accent; g.lineWidth = 4.5; g.stroke();
  }
  _stroke(pts) {
    const { g } = this; g.beginPath(); pts.forEach((q, i) => { const px = this.X(q.x), py = this.Y(q.y); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.strokeStyle = COL.ink; g.lineWidth = 3; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
  }

  _handles(s) {
    const { g } = this, hs = this.handles(s.model, s), t = s.time || 0;
    for (const h of hs) {
      const px = this.X(h.x), py = this.Y(h.y);
      if (h.kind === 'vertex') {                                      // a corner: drag it up or down onto the curve
        const on = h.i === s.focus, r = on ? 15 : 12;
        g.fillStyle = h.i < 0 ? COL.ink : COL.accent; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); g.stroke();
        if (s.labels && on) this._pill(px, py - 32, 'drag');
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py - 5); g.lineTo(px, py + 5); g.moveTo(px - 3, py - 2.5); g.lineTo(px, py - 5.5); g.lineTo(px + 3, py - 2.5); g.moveTo(px - 3, py + 2.5); g.lineTo(px, py + 5.5); g.lineTo(px + 3, py + 2.5); g.stroke();
      } else if (h.kind === 'tip') {                                         // the arm you pull to change how much it bends
        const hn = s.model.ns[h.i], hx = this.X(hn.p), hy = this.Y(s.model.f(hn.p));
        g.setLineDash([3, 5]); g.strokeStyle = COL.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(hx, hy); g.lineTo(px, py); g.stroke(); g.setLineDash([]);
        g.fillStyle = COL.accent; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 15, 0, TAU); g.fill(); g.stroke();
        if (s.labels) this._pill(px, py - 30, 'pull');
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py - 5); g.lineTo(px, py + 5); g.moveTo(px - 3, py - 2.5); g.lineTo(px, py - 5.5); g.lineTo(px + 3, py - 2.5); g.moveTo(px - 3, py + 2.5); g.lineTo(px, py + 5.5); g.lineTo(px + 3, py + 2.5); g.stroke();
      } else if (h.kind === 'hinge') {                                // where the bend sits
        const sel = h.i === s.sel, n = s.model.ns[h.i];
        g.fillStyle = '#fff'; g.strokeStyle = COL.ink; g.lineWidth = sel ? 3.5 : 2.5; g.beginPath(); g.arc(px, py, sel ? 12 : 8.5, 0, TAU); g.fill(); g.stroke();
        if (s.labels && sel) this._pill(px, py + 30, 'slide');
        g.strokeStyle = COL.ink; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); const a = n.s * 4; g.moveTo(px - a * 0.3, py - 3.5); g.lineTo(px + a * 0.7, py); g.lineTo(px - a * 0.3, py + 3.5); g.stroke();   // little arrow = which side bends
      } else {                                                         // the two ends of the straight line
        const pulse = s.pulse ? 1 + 0.18 * Math.sin(t * 5) : 1;
        g.fillStyle = COL.ink; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 13 * pulse, 0, TAU); g.fill(); g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py - 5); g.lineTo(px, py + 5); g.stroke();
      }
    }
  }
}

// small helper: a sparkline of the match score while the computer learns
export function drawSpark(canvas, hist, good) {
  const g = canvas.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), w = 120, h = 34;
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  if (hist.length < 2) return;
  g.beginPath(); hist.forEach((v, i) => { const x = (i / (hist.length - 1)) * (w - 2) + 1, y = h - 2 - (v / 100) * (h - 4); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.strokeStyle = good ? COL.good : COL.accent; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
}
