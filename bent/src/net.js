// ---------------------------------------------------------------------------
// net.js - the little network picture. Each circle is one bend (one neuron), drawn as the bend it makes.
// Tap a circle to switch that bend off and on.
// ---------------------------------------------------------------------------
import { COL } from './plot.js';
const TAU = Math.PI * 2;
const FONT = '600 13px "Bricolage Grotesque", system-ui, sans-serif';

export class Net {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.W = 0; this.H = 0; this.dpr = 1; this.nodes = []; }
  resize() { const r = this.c.getBoundingClientRect(); this.dpr = Math.min(window.devicePixelRatio || 1, 2); this.W = r.width; this.H = r.height; this.c.width = Math.round(r.width * this.dpr); this.c.height = Math.round(r.height * this.dpr); }

  // which bend is under this point? (or -1)
  hit(px, py) { let best = -1, bd = 1e9; for (const n of this.nodes) { const d = Math.hypot(n.x - px, n.y - py); if (d < n.r + 7 && d < bd) { bd = d; best = n.i; } } return best; }

  draw(model, sel, o = {}) {
    const { g, dpr, W, H } = this; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (W < 10) return;
    const N = model.ns.length, inX = Math.max(22, W * 0.1), outX = W - Math.max(22, W * 0.1), cy = H / 2 + 6;
    const ax0 = W * 0.26, ax1 = W * 0.74, ay0 = 26, ay1 = H - 12;
    // pick the biggest circles that still fit
    let r = 6, rows = 1, cols = Math.max(1, N);
    for (let rr = 17; rr >= 6; rr--) { const rw = Math.max(1, Math.floor((ay1 - ay0) / (2 * rr + 6))), cl = Math.ceil(Math.max(1, N) / rw); if (cl * (2 * rr + 12) <= ax1 - ax0) { r = rr; rows = Math.min(rw, Math.max(1, N)); cols = cl; break; } }
    rows = Math.min(rows, Math.max(1, N)); cols = Math.ceil(Math.max(1, N) / rows);
    this.nodes = [];
    for (let i = 0; i < N; i++) {
      const c = Math.floor(i / rows), rIdx = i % rows, inCol = c < cols - 1 ? rows : N - (cols - 1) * rows;
      const x = cols === 1 ? (ax0 + ax1) / 2 : ax0 + (c * (ax1 - ax0)) / (cols - 1), y = (ay0 + ay1) / 2 + (rIdx - (inCol - 1) / 2) * Math.min(2 * r + 6, (ay1 - ay0) / Math.max(1, inCol));
      this.nodes.push({ i, x, y, r });
    }
    // the straight-line part skips over the bends
    g.strokeStyle = COL.ink; g.globalAlpha = 0.45; g.lineWidth = 1.5; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(inX, cy - 14); g.bezierCurveTo(inX + 20, 8, outX - 20, 8, outX, cy - 14); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = COL.muted; g.font = FONT; g.textAlign = 'center'; g.fillText('straight line', W / 2, 16);
    // wires
    for (const n of this.nodes) {
      const q = model.ns[n.i], w = Math.min(3.2, 0.6 + Math.abs(q.v) * 1.3), col = q.v >= 0 ? COL.accent : COL.good; g.globalAlpha = q.off ? 0.12 : 0.5; g.strokeStyle = col; g.lineWidth = w;
      g.beginPath(); g.moveTo(inX + 14, cy); g.lineTo(n.x - n.r, n.y); g.moveTo(n.x + n.r, n.y); g.lineTo(outX - 14, cy); g.stroke();
    }
    g.globalAlpha = 1;
    // input / output
    for (const [x, t] of [[inX, 'x'], [outX, 'y']]) { g.fillStyle = COL.ink; g.beginPath(); g.arc(x, cy, 14, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = '700 15px "Bricolage Grotesque", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, cy + 1); }
    g.textBaseline = 'alphabetic';
    // the bends themselves
    for (const n of this.nodes) {
      const q = model.ns[n.i], col = q.v >= 0 ? COL.accent : COL.good, isSel = n.i === sel, glow = o.glow === n.i;
      if (glow) { g.fillStyle = 'rgba(228,87,46,0.18)'; g.beginPath(); g.arc(n.x, n.y, n.r + 6, 0, TAU); g.fill(); }
      g.fillStyle = q.off ? '#efe9db' : '#fff'; g.strokeStyle = q.off ? '#b9b09c' : isSel ? COL.ink : col; g.lineWidth = isSel ? 3 : 2; g.setLineDash(q.off ? [3, 3] : []);
      g.beginPath(); g.arc(n.x, n.y, n.r, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]);
      if (n.r >= 8) {                                                    // the bend it makes: flat, then a slope
        const k = n.r * 0.6, h = n.r * 0.3, sg = q.v >= 0 ? 1 : -1, s = q.s, flatY = n.y + sg * h, endY = n.y - sg * h;
        g.strokeStyle = q.off ? '#b9b09c' : col; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(n.x - s * k, flatY); g.lineTo(n.x, flatY); g.lineTo(n.x + s * k, endY); g.stroke();
      }
    }
    g.fillStyle = COL.muted; g.font = FONT; g.textAlign = 'center'; g.fillText(N + (N === 1 ? ' neuron' : ' neurons'), W / 2, H - 2);
  }

  // scene 2: what is "a bend"?  max(0, x): flat, then a slope
  drawExplainer() {
    const { g, dpr, W, H } = this; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); this.nodes = [];
    const x0 = W * 0.12, x1 = W * 0.88, y0 = H * 0.68, y1 = H * 0.16, mx = (x0 + x1) / 2;
    g.strokeStyle = '#d3c9b2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.moveTo(mx, H * 0.1); g.lineTo(mx, y0 + 4); g.stroke();
    g.strokeStyle = COL.accent; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(mx, y0); g.lineTo(x1, y1); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = COL.ink; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, y0, 8, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = COL.ink; g.font = '600 14px "Bricolage Grotesque", system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('flat', x0 + 6, y0 - 10); g.textAlign = 'right'; g.fillText('slope', (mx + x1) / 2 - 14, (y0 + y1) / 2 - 6);
    g.fillStyle = COL.muted; g.textAlign = 'center'; g.fillText('a neuron\u2019s picture: flat, then a slope', W / 2, H - 10);
  }
}
