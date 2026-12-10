// ---------------------------------------------------------------------------
// draw.js - everything you see, drawn in code with Canvas 2D (no image files).
// World units -> pixels: px = world * scale. scale = min(width, height) / 600.
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;

export const PALETTES = [
  ['#ffb347', '#ff8fb1', '#ffe066', '#b8f27c', '#ff9f80', '#f5f3ff', '#ffc6e0', '#9af0d0', '#ffd23f'],   // sunny
  ['#ff6ec7', '#ffa8e0', '#c8a2ff', '#fff176', '#ff8a8a', '#fff', '#ffd1f0', '#a5f3ff', '#ffe14d'],      // candy
  ['#ffffff', '#e8f6ff', '#ffe8a3', '#ffffff', '#d0ecff', '#fff4d6', '#f0fbff', '#ffe8a3', '#ffd23f'],   // pearl
  ['#ff5252', '#ff8c42', '#ffd23f', '#6be675', '#4fe3d6', '#5aa9ff', '#b388ff', '#ff7ac8', '#ffffff'],   // rainbow
];

export class Renderer {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d', { alpha: false });
    this.W = 0; this.H = 0; this.dpr = 1; this.scale = 1; this.t = 0;
    this.reduce = false; this.lite = false; this.palette = 0;
    this.bubbles = []; this.weeds = []; this.ripples = []; this.sparks = [];
  }

  resize(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr; this.scale = Math.min(W, H) / 600;
    this.c.width = Math.round(W * dpr); this.c.height = Math.round(H * dpr);
    // pre-render the parts that never change
    this.bg = this._offscreen(W, H, dpr, g => {
      const sea = g.createLinearGradient(0, 0, 0, H);
      sea.addColorStop(0, '#8cecff'); sea.addColorStop(0.45, '#2aa7d8'); sea.addColorStop(1, '#0a4a86');
      g.fillStyle = sea; g.fillRect(0, 0, W, H);
      const sandTop = H * 0.93; g.fillStyle = '#f3dfa6'; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) g.lineTo(x, sandTop + Math.sin(x * 0.012) * 6 + Math.sin(x * 0.05) * 2);
      g.lineTo(W, H); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, H * 0.985, W, H);
    });
    this.vig = this._offscreen(W, H, dpr, g => {
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(0,30,80,0)'); v.addColorStop(1, 'rgba(0,30,80,0.38)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    });
    this.weeds = Array.from({ length: Math.max(6, Math.round(W / 70)) }, (_, i) => ({ x: (i + Math.random() * 0.8) / Math.max(6, Math.round(W / 70)) * W, h: 40 + Math.random() * 70, ph: Math.random() * 6 }));
    this.bubbles = Array.from({ length: this.lite ? 14 : 28 }, () => this._bubble(true));
  }
  _offscreen(W, H, dpr, fn) {
    const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.scale(dpr, dpr); fn(g); return c;
  }
  _bubble(anywhere) { return { x: Math.random() * this.W, y: anywhere ? Math.random() * this.H : this.H + 10, r: 2 + Math.random() * 6, v: 14 + Math.random() * 26, ph: Math.random() * 6 }; }

  // ---- effects other code can trigger ----
  ripple(x, y, color = '#fff') { this.ripples.push({ x, y, t: 0, color }); if (this.ripples.length > 12) this.ripples.shift(); }
  sparkle(x, y, n = 12, spread = 60) {
    if (this.reduce) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = Math.random() * spread;
      this.sparks.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 - 20, t: 0, life: 0.8 + Math.random() * 0.8, s: 4 + Math.random() * 7, hue: Math.random() < 0.5 ? '#fff' : '#ffe27a' });
    }
    if (this.sparks.length > 160) this.sparks.splice(0, this.sparks.length - 160);
  }
  popBubbles(x, y, n = 6) { for (let i = 0; i < n; i++) this.bubbles.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 20, r: 2 + Math.random() * 4, v: 40 + Math.random() * 40, ph: Math.random() * 6, temp: 1.4 }); }

  // ---- one frame. `s` carries everything the scenes want shown ----
  draw(dt, s) {
    const { g, W, H, dpr } = this, sc = this.scale; this.t += dt;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.bg, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._beams(); this._weeds(); this._bubbles(dt);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    if (s.rings) this._rings(s.rings);
    if (s.overlay && s.sel >= 0) this._overlay(s);
    this._fish(s.flock, s.sel);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const sh of s.sharks) this._shark(sh);
    this._ripples(dt); this._sparks(dt);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.vig, 0, 0);
  }

  _beams() {
    const { g, W, H, t } = this; g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const x = W * (0.1 + i * 0.22) + Math.sin(t * (this.reduce ? 0.05 : 0.2) + i) * W * 0.04, w = W * 0.07;
      const gr = g.createLinearGradient(0, 0, 0, H * 0.8); gr.addColorStop(0, 'rgba(255,255,255,0.20)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w * 0.4, 0); g.lineTo(x + w * 0.4, 0); g.lineTo(x + w * 1.8, H * 0.8); g.lineTo(x - w * 1.2, H * 0.8); g.fill();
    }
    g.restore();
  }
  _weeds() {
    const { g, H, t } = this, base = H * 0.94; g.lineCap = 'round';
    for (const w of this.weeds) for (let b = 0; b < 3; b++) {
      const sway = Math.sin(t * (this.reduce ? 0.3 : 1) + w.ph + b) * 10, x = w.x + (b - 1) * 9, hh = w.h * (0.7 + b * 0.2);
      g.strokeStyle = b === 1 ? '#2fbf71' : '#1f9d63'; g.lineWidth = 6 - b;
      g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x + sway, base - hh * 0.55, x + sway * 1.6, base - hh); g.stroke();
    }
  }
  _bubbles(dt) {
    const { g } = this; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]; b.y -= b.v * dt; b.x += Math.sin(this.t * 1.5 + b.ph) * 8 * dt;
      if (b.temp) { b.temp -= dt; if (b.temp <= 0) { this.bubbles.splice(i, 1); continue; } }
      else if (b.y < -10) { this.bubbles[i] = this._bubble(false); continue; }
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.25, 0, TAU); g.fill();
    }
  }

  _fish(f, sel) {
    const { g, dpr, scale } = this, pal = PALETTES[this.palette], k = dpr * scale, t = this.t, n = f.n;
    for (let kind = 0; kind < 9; kind++) {      // draw one colour at a time = fewer state changes
      g.fillStyle = pal[kind];
      for (let i = 0; i < n; i++) {
        if (f.kind[i] !== kind) continue;
        const hd = f.hd[i], c = Math.cos(hd), s = Math.sin(hd), big = kind === 8 ? 1.4 : 1;
        const tr = Math.min(Math.abs(f.turn[i]), 6), stretch = 1 + tr * 0.03;      // squash & stretch when turning
        g.setTransform(c * k * big * stretch, s * k * big * stretch, -s * k * big / stretch, c * k * big / stretch, f.x[i] * k, f.y[i] * k);
        const wig = Math.sin(t * (10 + f.scare[i] * 14) + i) * (2.2 + f.scare[i] * 2) + Math.max(-3, Math.min(3, f.turn[i] * 0.8));
        g.beginPath();
        g.moveTo(9, 0); g.quadraticCurveTo(4, -6.2, -5, -2.6); g.lineTo(-9, -4.5 + wig * 0.4); g.quadraticCurveTo(-7, 0, -9, 4.5 + wig * 0.4); g.lineTo(-5, 2.6); g.quadraticCurveTo(4, 6.2, 9, 0);
        g.fill();
      }
    }
    if (!this.lite) {                                          // eyes in two quick passes
      g.fillStyle = '#fff';
      for (let i = 0; i < n; i++) { const c = Math.cos(f.hd[i]), s = Math.sin(f.hd[i]), big = f.kind[i] === 8 ? 1.4 : 1;
        g.setTransform(c * k * big, s * k * big, -s * k * big, c * k * big, f.x[i] * k, f.y[i] * k); g.beginPath(); g.arc(4.2, -1.4, 1.7 + f.scare[i], 0, TAU); g.fill(); }
      g.fillStyle = '#12304f';
      for (let i = 0; i < n; i++) { const c = Math.cos(f.hd[i]), s = Math.sin(f.hd[i]), big = f.kind[i] === 8 ? 1.4 : 1;
        g.setTransform(c * k * big, s * k * big, -s * k * big, c * k * big, f.x[i] * k, f.y[i] * k); g.beginPath(); g.arc(4.7, -1.4, 0.85, 0, TAU); g.fill(); }
    }
    if (sel >= 0 && sel < n) {                                 // halo around the fish we are studying
      g.setTransform(k, 0, 0, k, 0, 0);
      const pulse = 1 + Math.sin(t * 5) * 0.12;
      g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.beginPath(); g.arc(f.x[sel], f.y[sel], 15 * pulse, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 5; g.beginPath(); g.arc(f.x[sel], f.y[sel], 15 * pulse, 0, TAU); g.stroke();
    }
  }

  // little diagrams that show what one fish is "thinking"
  _overlay(s) {
    const { g, t } = this, f = s.flock, i = s.sel, p = f.p, info = s.info, x = f.x[i], y = f.y[i];
    const arrow = (x1, y1, x2, y2, col, w = 3) => {
      const a = Math.atan2(y2 - y1, x2 - x1), h = 9;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - Math.cos(a - 0.45) * h, y2 - Math.sin(a - 0.45) * h); g.lineTo(x2 - Math.cos(a + 0.45) * h, y2 - Math.sin(a + 0.45) * h); g.fill();
    };
    const circle = (r, col, dash) => { g.save(); g.setLineDash(dash ? [6, 6] : []); g.lineDashOffset = -t * 12; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.restore(); };
    if (s.overlay === 'sep') {
      g.fillStyle = 'rgba(255,90,110,0.18)'; g.beginPath(); g.arc(x, y, p.sepDist, 0, TAU); g.fill();
      circle(p.sepDist, '#ff5a6e', true);
      for (const j of info.close.slice(0, 8)) {
        g.strokeStyle = 'rgba(255,90,110,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(f.x[j], f.y[j]); g.stroke();
        const dx = x - f.x[j], dy = y - f.y[j], d = Math.hypot(dx, dy) || 1; arrow(x, y, x + dx / d * 30, y + dy / d * 30, '#fff');
      }
    } else if (s.overlay === 'ali') {
      circle(p.vision, 'rgba(255,255,255,0.7)', true);
      for (const j of info.neighbors) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(f.x[j], f.y[j]); g.stroke(); }
      const L = 0.55, own = Math.hypot(f.vx[i], f.vy[i]) || 1;
      arrow(x, y, x + f.vx[i] / own * 38, y + f.vy[i] / own * 38, '#ffb347', 3.5);
      if (info.neighbors.length) { const m = Math.hypot(info.avgVx, info.avgVy) || 1; arrow(x, y, x + info.avgVx / m * 52, y + info.avgVy / m * 52, '#ffffff', 3.5); }
    } else if (s.overlay === 'coh') {
      circle(p.vision, 'rgba(255,255,255,0.7)', true);
      for (const j of info.neighbors) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(f.x[j], f.y[j], 2.5, 0, TAU); g.fill(); }
      if (info.neighbors.length) {
        const pulse = 1 + Math.sin(t * 6) * 0.2; g.strokeStyle = '#ffe27a'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(info.cx - 8 * pulse, info.cy); g.lineTo(info.cx + 8 * pulse, info.cy); g.moveTo(info.cx, info.cy - 8 * pulse); g.lineTo(info.cx, info.cy + 8 * pulse); g.stroke();
        arrow(x, y, x + (info.cx - x) * 0.75, y + (info.cy - y) * 0.75, '#ffe27a', 3.5);
      }
    }
  }

  _rings(rings) {
    const { g, t } = this;
    for (const r of rings) {
      const pulse = 1 + Math.sin(t * 4 + r.x) * 0.04;
      g.save(); g.globalAlpha = r.done ? 0.35 : 1;
      for (const [w, a] of [[16, 0.12], [9, 0.25], [4, 0.9]]) { g.strokeStyle = r.done ? `rgba(120,255,170,${a})` : `rgba(255,236,140,${a})`; g.lineWidth = w; g.beginPath(); g.arc(r.x, r.y, r.r * pulse, 0, TAU); g.stroke(); }
      if (!r.done && r.progress > 0) { g.strokeStyle = '#7dffae'; g.lineWidth = 7; g.beginPath(); g.arc(r.x, r.y, r.r * pulse + 12, -Math.PI / 2, -Math.PI / 2 + TAU * r.progress); g.stroke(); }
      g.restore();
    }
  }

  _shark(sh) {   // a cute shark following the finger; sh.x/y in screen px, sh.size 0..1
    const { g, t } = this, s = 26 * sh.size * (0.6 + sh.scale * 0.5), a = sh.angle;
    if (s < 1) return;
    g.save(); g.translate(sh.x, sh.y); g.rotate(a); g.globalAlpha = Math.min(1, sh.size * 1.5);
    const wag = Math.sin(t * 9) * 0.25;
    g.fillStyle = '#6f8fb4'; g.beginPath(); g.moveTo(-s * 1.1, 0); g.lineTo(-s * 2.1, -s * 0.8 + wag * s); g.lineTo(-s * 1.8, 0); g.lineTo(-s * 2.1, s * 0.8 + wag * s); g.closePath(); g.fill();   // tail
    g.beginPath(); g.moveTo(-s * 0.2, -s * 0.7); g.lineTo(-s * 0.7, -s * 1.5); g.lineTo(-s * 0.9, -s * 0.6); g.fill();                                                                   // fin
    g.beginPath(); g.ellipse(0, 0, s * 1.5, s * 0.85, 0, 0, TAU); g.fill();                                                                                                                // body
    g.fillStyle = '#eef6ff'; g.beginPath(); g.ellipse(s * 0.2, s * 0.3, s * 1.2, s * 0.45, 0, 0, Math.PI); g.fill();                                                                       // belly
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.85, -s * 0.2, s * 0.26, 0, TAU); g.fill();
    g.fillStyle = '#12304f'; g.beginPath(); g.arc(s * 0.93, -s * 0.2, s * 0.12, 0, TAU); g.fill();
    g.strokeStyle = '#12304f'; g.lineWidth = Math.max(1.5, s * 0.08); g.lineCap = 'round'; g.beginPath(); g.arc(s * 0.85, s * 0.12, s * 0.35, 0.2, 1.3); g.stroke();                              // smile
    g.restore();
  }

  _ripples(dt) {
    const { g } = this;
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]; r.t += dt; if (r.t > 0.8) { this.ripples.splice(i, 1); continue; }
      const k = r.t / 0.8; g.strokeStyle = r.color; g.globalAlpha = 1 - k; g.lineWidth = 4 * (1 - k) + 1;
      g.beginPath(); g.arc(r.x, r.y, 10 + k * 70, 0, TAU); g.stroke(); g.globalAlpha = 1;
    }
  }
  _sparks(dt) {
    const { g } = this;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]; p.t += dt; if (p.t > p.life) { this.sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; const k = p.t / p.life, s = p.s * (1 - k * 0.6);
      g.save(); g.translate(p.x, p.y); g.rotate(p.t * 3); g.globalAlpha = 1 - k; g.fillStyle = p.hue;
      g.beginPath(); for (let j = 0; j < 8; j++) { const r = j % 2 ? s * 0.3 : s; g.lineTo(Math.cos(j * Math.PI / 4) * r, Math.sin(j * Math.PI / 4) * r); } g.fill(); g.restore();
    }
  }
}
