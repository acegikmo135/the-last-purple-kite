// ---------------------------------------------------------------------------
// draw.js - everything you see, drawn in code with Canvas 2D (no image files).
// World units -> pixels: px = world * scale. scale = min(width, height) / 600.
//
// Look: a calm, dark sea. Light fish (easy to see), one flat red shark (the only
// "danger" colour), and one colour per rule in the teaching diagrams.
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;

export const RULE_COLORS = { sep: '#b79cff', ali: '#ffd166', coh: '#5fe0cc' };   // rule 1, 2, 3
export const SHARK = '#ff6a5c';

// 9 colours: 0-7 are the normal fish, 8 is the rare bigger one (every 25th fish)
export const PALETTES = [
  ['#e9f2f6', '#d3e5ee', '#f6fafc', '#bcd5e1', '#e9f2f6', '#cde0ea', '#f6fafc', '#a9c7d6', '#ff9a6b'],   // silver
  ['#ffe0b3', '#ffc285', '#fff0d9', '#ffa66e', '#ffe0b3', '#ffd0a0', '#fff0d9', '#ff9460', '#ffffff'],   // ember
  ['#c4f6ea', '#86e6d2', '#e8fcf7', '#61d6c5', '#c4f6ea', '#9eeedc', '#e8fcf7', '#4cc5ba', '#ffd36e'],   // lagoon
  ['#e8d9ff', '#c9afff', '#f5edff', '#ffb8d4', '#e8d9ff', '#dac2ff', '#f5edff', '#ff9fc3', '#ffe08a'],   // dusk
];
const FISH_SCALE = 1.12;

export class Renderer {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d', { alpha: false });
    this.W = 0; this.H = 0; this.dpr = 1; this.scale = 1; this.t = 0;
    this.reduce = false; this.lite = false; this.palette = 0;
    this.motes = []; this.ripples = []; this.sparks = [];
  }

  resize(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr; this.scale = Math.min(W, H) / 600;
    this.c.width = Math.round(W * dpr); this.c.height = Math.round(H * dpr);
    // pre-render the parts that never change: water + a soft light from above
    this.bg = this._offscreen(W, H, dpr, g => {
      const sea = g.createLinearGradient(0, 0, 0, H);
      sea.addColorStop(0, '#15485f'); sea.addColorStop(0.5, '#0b2c42'); sea.addColorStop(1, '#061622');
      g.fillStyle = sea; g.fillRect(0, 0, W, H);
      const light = g.createRadialGradient(W * 0.5, -H * 0.05, 0, W * 0.5, -H * 0.05, Math.max(W, H) * 0.95);
      light.addColorStop(0, 'rgba(120,205,230,0.30)'); light.addColorStop(1, 'rgba(120,205,230,0)');
      g.fillStyle = light; g.fillRect(0, 0, W, H);
    });
    this.vig = this._offscreen(W, H, dpr, g => {
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.78);
      v.addColorStop(0, 'rgba(2,10,16,0)'); v.addColorStop(1, 'rgba(2,10,16,0.45)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    });
    const n = Math.round(Math.min(70, Math.max(26, (W * H) / 9000)) * (this.lite ? 0.6 : 1));
    this.motes = Array.from({ length: n }, () => this._mote(true));
  }
  _offscreen(W, H, dpr, fn) {
    const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.scale(dpr, dpr); fn(g); return c;
  }
  // "marine snow": tiny specks drifting slowly. Gives depth, costs nothing.
  _mote(anywhere) { return { x: Math.random() * this.W, y: anywhere ? Math.random() * this.H : this.H + 6, r: 0.7 + Math.random() * 1.7, v: 3 + Math.random() * 9, ph: Math.random() * 6, a: 0.12 + Math.random() * 0.28 }; }

  // ---- effects other code can trigger ----
  ripple(x, y, color = '#fff') { this.ripples.push({ x, y, t: 0, color }); if (this.ripples.length > 12) this.ripples.shift(); }
  sparkle(x, y, n = 12, spread = 60) {
    if (this.reduce) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = Math.random() * spread;
      this.sparks.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * 22, vy: Math.sin(a) * 22 - 14, t: 0, life: 0.7 + Math.random() * 0.8, s: 1.6 + Math.random() * 2.6, hue: Math.random() < 0.6 ? '#ffffff' : '#ffd166' });
    }
    if (this.sparks.length > 160) this.sparks.splice(0, this.sparks.length - 160);
  }
  popBubbles(x, y, n = 6) { for (let i = 0; i < n; i++) this.motes.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 20, r: 2 + Math.random() * 3.5, v: 40 + Math.random() * 40, ph: Math.random() * 6, a: 0.7, temp: 1.2 }); }

  // ---- one frame. `s` carries everything the scenes want shown ----
  draw(dt, s) {
    const { g, dpr } = this, sc = this.scale; this.t += dt;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.bg, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._motes(dt);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    if (s.rings) this._rings(s.rings);
    if (s.overlay && s.sel >= 0) this._overlay(s);
    this._fish(s.flock, s.sel);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const sh of s.sharks) this._shark(sh);
    this._ripples(dt); this._sparks(dt);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.vig, 0, 0);
  }

  _motes(dt) {
    const { g } = this;
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i]; m.y -= m.v * dt; m.x += Math.sin(this.t * 0.8 + m.ph) * 5 * dt;
      if (m.temp) {
        m.temp -= dt; if (m.temp <= 0) { this.motes.splice(i, 1); continue; }
        g.strokeStyle = `rgba(255,255,255,${Math.min(0.6, m.temp) * 0.9})`; g.lineWidth = 1.2; g.beginPath(); g.arc(m.x, m.y, m.r, 0, TAU); g.stroke(); continue;
      }
      if (m.y < -6) { this.motes[i] = this._mote(false); continue; }
      g.fillStyle = `rgba(210,240,250,${m.a})`; g.beginPath(); g.arc(m.x, m.y, m.r, 0, TAU); g.fill();
    }
  }

  _fish(f, sel) {
    const { g, dpr, scale } = this, pal = PALETTES[this.palette], k = dpr * scale * FISH_SCALE, t = this.t, n = f.n;
    for (let kind = 0; kind < 9; kind++) {      // draw one colour at a time = fewer state changes
      g.fillStyle = pal[kind];
      for (let i = 0; i < n; i++) {
        if (f.kind[i] !== kind) continue;
        const hd = f.hd[i], c = Math.cos(hd), s = Math.sin(hd), big = kind === 8 ? 1.35 : 1;
        const tr = Math.min(Math.abs(f.turn[i]), 6), stretch = 1 + tr * 0.025;      // a little squash & stretch when turning
        g.setTransform(c * k * big * stretch, s * k * big * stretch, -s * k * big / stretch, c * k * big / stretch, f.x[i] * dpr * scale, f.y[i] * dpr * scale);
        const wig = Math.sin(t * (10 + f.scare[i] * 14) + i) * (2 + f.scare[i] * 2) + Math.max(-3, Math.min(3, f.turn[i] * 0.8));
        g.beginPath();
        g.moveTo(10, 0); g.quadraticCurveTo(5, -4.4, -4, -2.3); g.lineTo(-9, -4.6 + wig * 0.4); g.lineTo(-6.6, 0); g.lineTo(-9, 4.6 + wig * 0.4); g.lineTo(-4, 2.3); g.quadraticCurveTo(5, 4.4, 10, 0);
        g.fill();
      }
    }
    if (sel >= 0 && sel < n) {                                 // a thin halo around the fish we are studying
      g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      const pulse = 1 + Math.sin(t * 4) * 0.06;
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.6; g.beginPath(); g.arc(f.x[sel], f.y[sel], 14 * pulse, 0, TAU); g.stroke();
    }
  }

  // little diagrams that show what one fish is "thinking" (one colour per rule)
  _overlay(s) {
    const { g, t } = this, f = s.flock, i = s.sel, p = f.p, info = s.info, x = f.x[i], y = f.y[i];
    const arrow = (x1, y1, x2, y2, col, w = 2.6) => {
      const a = Math.atan2(y2 - y1, x2 - x1), h = 8;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - Math.cos(a - 0.5) * h, y2 - Math.sin(a - 0.5) * h); g.lineTo(x2 - Math.cos(a + 0.5) * h, y2 - Math.sin(a + 0.5) * h); g.fill();
    };
    const circle = (r, col, dash) => { g.save(); g.setLineDash(dash ? [5, 6] : []); g.lineDashOffset = -t * 10; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.restore(); };
    if (s.overlay === 'sep') {
      const C = RULE_COLORS.sep;
      g.fillStyle = 'rgba(183,156,255,0.14)'; g.beginPath(); g.arc(x, y, p.sepDist, 0, TAU); g.fill();
      circle(p.sepDist, C, true);
      for (const j of info.close.slice(0, 8)) {
        g.strokeStyle = 'rgba(183,156,255,0.85)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(f.x[j], f.y[j]); g.stroke();
        const dx = x - f.x[j], dy = y - f.y[j], d = Math.hypot(dx, dy) || 1; arrow(x, y, x + dx / d * 28, y + dy / d * 28, '#fff', 2.2);
      }
    } else if (s.overlay === 'ali') {
      const C = RULE_COLORS.ali;
      circle(p.vision, 'rgba(255,255,255,0.45)', true);
      for (const j of info.neighbors) { g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(f.x[j], f.y[j]); g.stroke(); }
      const own = Math.hypot(f.vx[i], f.vy[i]) || 1;
      arrow(x, y, x + f.vx[i] / own * 36, y + f.vy[i] / own * 36, '#fff', 3);
      if (info.neighbors.length) { const m = Math.hypot(info.avgVx, info.avgVy) || 1; arrow(x, y, x + info.avgVx / m * 52, y + info.avgVy / m * 52, C, 3); }
    } else if (s.overlay === 'coh') {
      const C = RULE_COLORS.coh;
      circle(p.vision, 'rgba(255,255,255,0.45)', true);
      for (const j of info.neighbors) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(f.x[j], f.y[j], 2.2, 0, TAU); g.fill(); }
      if (info.neighbors.length) {
        const pulse = 1 + Math.sin(t * 5) * 0.15; g.strokeStyle = C; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(info.cx - 8 * pulse, info.cy); g.lineTo(info.cx + 8 * pulse, info.cy); g.moveTo(info.cx, info.cy - 8 * pulse); g.lineTo(info.cx, info.cy + 8 * pulse); g.stroke();
        arrow(x, y, x + (info.cx - x) * 0.75, y + (info.cy - y) * 0.75, C, 3);
      }
    }
  }

  _rings(rings) {
    const { g, t } = this;
    for (const r of rings) {
      const pulse = 1 + Math.sin(t * 3 + r.x) * 0.015;
      g.save();
      g.fillStyle = r.done ? 'rgba(95,224,204,0.07)' : 'rgba(255,255,255,0.05)'; g.beginPath(); g.arc(r.x, r.y, r.r * pulse, 0, TAU); g.fill();
      g.strokeStyle = r.done ? 'rgba(95,224,204,0.55)' : 'rgba(255,255,255,0.9)'; g.lineWidth = 2.2; g.setLineDash(r.done ? [] : [7, 7]); g.lineDashOffset = -t * 8;
      g.beginPath(); g.arc(r.x, r.y, r.r * pulse, 0, TAU); g.stroke(); g.setLineDash([]);
      if (!r.done && r.progress > 0) { g.strokeStyle = RULE_COLORS.coh; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.arc(r.x, r.y, r.r * pulse + 9, -Math.PI / 2, -Math.PI / 2 + TAU * r.progress); g.stroke(); }
      g.restore();
    }
  }

  // the shark: a flat red silhouette plus a faint ring showing how far its scare reaches.
  // sh.x/y in screen px, sh.size 0..1
  _shark(sh) {
    const { g, t } = this, s = 15 * sh.size * (0.7 + sh.scale * 0.45), a = sh.angle;
    if (s < 1) return;
    const R = 95 * sh.scale * (0.5 + 0.5 * sh.size) * this.scale;            // same radius the simulation uses
    g.save(); g.translate(sh.x, sh.y);
    g.fillStyle = 'rgba(255,106,92,0.07)'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    g.setLineDash([4, 7]); g.lineDashOffset = -t * 10; g.strokeStyle = 'rgba(255,106,92,0.55)'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke(); g.setLineDash([]);
    g.rotate(a); g.globalAlpha = Math.min(1, sh.size * 1.6);
    const wag = Math.sin(t * 8) * 0.22;
    g.fillStyle = SHARK;
    g.beginPath();                                                           // body + tail
    g.moveTo(s * 2.1, 0); g.quadraticCurveTo(s * 1.1, -s * 0.8, -s * 0.9, -s * 0.34);
    g.lineTo(-s * 1.95, -s * 0.95 + wag * s); g.lineTo(-s * 1.55, wag * s * 0.4); g.lineTo(-s * 1.95, s * 0.95 + wag * s); g.lineTo(-s * 0.9, s * 0.34);
    g.quadraticCurveTo(s * 1.1, s * 0.8, s * 2.1, 0); g.fill();
    g.beginPath(); g.moveTo(s * 0.5, -s * 0.5); g.lineTo(-s * 0.3, -s * 1.3); g.lineTo(-s * 0.55, -s * 0.4); g.fill();   // dorsal fin
    g.beginPath(); g.moveTo(s * 0.35, s * 0.5); g.lineTo(-s * 0.15, s * 1.1); g.lineTo(-s * 0.4, s * 0.4); g.fill();       // side fin
    g.restore();
  }

  _ripples(dt) {
    const { g } = this;
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]; r.t += dt; if (r.t > 0.8) { this.ripples.splice(i, 1); continue; }
      const k = r.t / 0.8; g.strokeStyle = r.color; g.globalAlpha = (1 - k) * 0.8; g.lineWidth = 1.6;
      g.beginPath(); g.arc(r.x, r.y, 8 + k * 64, 0, TAU); g.stroke(); g.globalAlpha = 1;
    }
  }
  _sparks(dt) {
    const { g } = this;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]; p.t += dt; if (p.t > p.life) { this.sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; const k = p.t / p.life;
      g.globalAlpha = 1 - k; g.fillStyle = p.hue; g.beginPath(); g.arc(p.x, p.y, p.s * (1 - k * 0.5), 0, TAU); g.fill(); g.globalAlpha = 1;
    }
  }
}
