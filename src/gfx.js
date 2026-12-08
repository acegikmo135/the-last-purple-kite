// A tiny canvas-style drawing API on top of PixiJS v8 Graphics + Text.
// The art code calls g.save(), g.translate(), g.beginPath(), g.arc(), g.fill() ... and this turns it into Pixi shapes.
import { Graphics, Text, Color, FillGradient, CanvasTextMetrics, TextStyle } from 'pixi.js';

const colorCache = new Map(), gradCache = new Map();
function parseColor(s) {
  let c = colorCache.get(s);
  if (!c) { const k = new Color(s); c = { n: k.toNumber(), a: k.alpha }; colorCache.set(s, c); }
  return c;
}

export class Gfx {
  constructor(layer) {
    this.layer = layer; this.gPool = []; this.tPool = []; this.gi = 0; this.ti = 0; this.cur = null;
    this.fillStyle = '#000'; this.strokeStyle = '#000'; this.lineWidth = 1; this.lineCap = 'butt'; this.lineJoin = 'miter'; this.globalAlpha = 1;
    this.m = [1, 0, 0, 1, 0, 0]; this.stack = []; this.hasPt = false;
  }
  // call once at the start of every frame
  begin() {
    this.layer.removeChildren(); this.gi = 0; this.ti = 0; this.cur = null;
    this.m = [1, 0, 0, 1, 0, 0]; this.stack = []; this.globalAlpha = 1;
  }
  _g() {
    if (!this.cur) {
      let gr = this.gPool[this.gi++];
      if (!gr) { gr = new Graphics(); this.gPool.push(gr); }
      gr.clear(); this.layer.addChild(gr); this.cur = gr; this.hasPt = false; this._apply();
    }
    return this.cur;
  }
  _apply() { if (this.cur) this.cur.setTransform(...this.m); }

  // ---- transforms ----
  save() { this.stack.push({ m: this.m.slice(), a: this.globalAlpha }); }
  restore() { const s = this.stack.pop(); if (s) { this.m = s.m; this.globalAlpha = s.a; this._apply(); } }
  _mul(a, b, c, d, e, f) {
    const [A, B, C, D, E, F] = this.m;
    this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
    this._apply();
  }
  translate(x, y) { this._mul(1, 0, 0, 1, x, y); }
  scale(x, y) { this._mul(x, 0, 0, y, 0, 0); }
  rotate(r) { const c = Math.cos(r), s = Math.sin(r); this._mul(c, s, -s, c, 0, 0); }

  // ---- paths ----
  beginPath() { this._g().beginPath(); this.hasPt = false; }
  moveTo(x, y) { this._g().moveTo(x, y); this.hasPt = true; }
  lineTo(x, y) { if (!this.hasPt) this.moveTo(x, y); else this._g().lineTo(x, y); }
  closePath() { this._g().closePath(); this.hasPt = false; }
  bezierCurveTo(a, b, c, d, e, f) { this._g().bezierCurveTo(a, b, c, d, e, f); this.hasPt = true; }
  quadraticCurveTo(a, b, c, d) { this._g().quadraticCurveTo(a, b, c, d); this.hasPt = true; }
  arc(x, y, r, s, e, ccw = false) {
    if (Math.abs(e - s) >= Math.PI * 2 - 0.01) this._g().circle(x, y, r); else this._g().arc(x, y, r, s, e, ccw);
    this.hasPt = true;
  }
  ellipse(x, y, rx, ry, rot = 0) {
    if (!rot) { this._g().ellipse(x, y, rx, ry); return; }
    const pts = [], c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, px = Math.cos(a) * rx, py = Math.sin(a) * ry; pts.push(x + px * c - py * s, y + px * s + py * c); }
    this._g().poly(pts, true);
  }
  rect(x, y, w, h) { this._g().rect(x, y, w, h); }
  roundRect(x, y, w, h, r) { this._g().roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }

  // ---- paint ----
  linearGradient(x0, y0, x1, y1, stops) {
    const key = [x0, y0, x1, y1, ...stops.flat()].join('|');
    let gr = gradCache.get(key);
    if (!gr) {
      if (gradCache.size > 60) gradCache.clear();
      gr = new FillGradient({ type: 'linear', start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, colorStops: stops.map(([offset, color]) => ({ offset, color })), textureSpace: 'global' });
      gradCache.set(key, gr);
    }
    return gr;
  }
  fill() {
    const f = this.fillStyle, gr = this._g();
    if (typeof f === 'string') { const c = parseColor(f); gr.fill({ color: c.n, alpha: c.a * this.globalAlpha }); }
    else gr.fill({ fill: f, alpha: this.globalAlpha });
    this.hasPt = false;
  }
  stroke() {
    const c = parseColor(this.strokeStyle);
    this._g().stroke({ width: this.lineWidth, color: c.n, alpha: c.a * this.globalAlpha, cap: this.lineCap, join: this.lineJoin });
  }
  fillRect(x, y, w, h) { this.beginPath(); this.rect(x, y, w, h); this.fill(); }

  // ---- text (drawn as a Pixi Text node in z-order) ----
  _style(size, fill, stroke) {
    return { fontFamily: '"Baloo 2","Trebuchet MS","Comic Sans MS",system-ui,sans-serif', fontWeight: '800', fontSize: size, fill,
      stroke: stroke ? { color: stroke, width: size * 0.28, join: 'round' } : undefined };
  }
  text(s, x, y, size, fill, align = 'center', stroke = null) {
    this.cur = null;                       // later shapes go on top of this text
    let t = this.tPool[this.ti++];
    if (!t) { t = new Text({ text: s, style: this._style(size, fill, stroke), resolution: Math.min(window.devicePixelRatio || 1, 2) }); this.tPool.push(t); }
    const key = size + fill + stroke;
    if (t._key !== key) { t.style = this._style(size, fill, stroke); t._key = key; }
    if (t.text !== s) t.text = s;
    t.anchor.set(align === 'left' ? 0 : align === 'right' ? 1 : 0.5, 0.5);
    const [a, b, , , e, f] = this.m, sc = Math.hypot(a, b);
    t.position.set(this.m[0] * x + this.m[2] * y + e, this.m[1] * x + this.m[3] * y + f);
    t.scale.set(sc); t.rotation = Math.atan2(b, a); t.alpha = this.globalAlpha;
    this.layer.addChild(t);
  }
  measure(s, size) { return CanvasTextMetrics.measureText(s, new TextStyle(this._style(size, '#000', null))).width; }
}
