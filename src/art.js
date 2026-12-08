import { TAU, rand, clamp, lerp, rr, starPath } from './util.js';
import { COLORS } from './sim.js';
// ---------- all art is drawn in code ----------

export function kitePath(g, s) {
  g.beginPath(); g.moveTo(0, -s); g.lineTo(0.62 * s, -0.12 * s); g.lineTo(0, 0.9 * s); g.lineTo(-0.62 * s, -0.12 * s); g.closePath();
}

// o: {rot, sx, sy, mood:'happy'|'giggle'|'sad'|'wow', wig, look:{x,y}, alpha, seed, tailN}
export function drawKite(g, x, y, s, k, t, o = {}) {
  const col = COLORS[k.c], seed = o.seed || 0, wig = o.wig || 0;
  const rot = o.rot !== undefined ? o.rot : Math.sin(t * 1.8 + seed) * 0.12;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(o.sx || 1, o.sy || 1);
  g.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  g.lineJoin = 'round'; g.lineCap = 'round';

  // tail with bows
  const n = o.tailN === undefined ? 5 : o.tailN, pts = [[0, 0.9 * s]];
  for (let i = 1; i <= n; i++)
    pts.push([Math.sin(t * 4 + i * 0.9 + seed) * s * (0.12 + wig * 0.3) * i / 3, 0.9 * s + i * 0.3 * s]);
  g.strokeStyle = col.dark; g.lineWidth = Math.max(1.5, s * 0.05);
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
  for (let i = 1; i <= n; i++) {
    const [px, py] = pts[i], b = 0.16 * s;
    g.fillStyle = i % 2 ? col.main : '#fff';
    g.beginPath(); g.moveTo(px, py); g.lineTo(px - b, py - b * 0.7); g.lineTo(px - b, py + b * 0.7); g.closePath();
    g.moveTo(px, py); g.lineTo(px + b, py - b * 0.7); g.lineTo(px + b, py + b * 0.7); g.closePath(); g.fill();
  }

  // body: two halves
  kitePath(g, s); g.fillStyle = col.main; g.fill();
  g.beginPath(); g.moveTo(0, -s); g.lineTo(-0.62 * s, -0.12 * s); g.lineTo(0, 0.9 * s); g.closePath(); g.fillStyle = col.light; g.fill();
  // decoration (drawn to stay inside the diamond)
  if (k.d) {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    if (k.d === 1) for (const yy of [-0.5, -0.12, 0.26]) {   // stripes: slices of the diamond
      const hw = y => 0.62 * s * (y < -0.12 * s ? (y + s) / (0.88 * s) : (0.9 * s - y) / (1.02 * s)), y0 = yy * s, y1 = y0 + 0.11 * s;
      g.beginPath(); g.moveTo(-hw(y0), y0); g.lineTo(hw(y0), y0); g.lineTo(hw(y1), y1); g.lineTo(-hw(y1), y1); g.closePath(); g.fill();
    }
    if (k.d === 2) for (const [dx, dy] of [[-0.25, -0.45], [0.25, -0.45], [0, -0.05], [-0.22, 0.35], [0.22, 0.35]]) { g.beginPath(); g.arc(dx * s, dy * s, 0.1 * s, 0, TAU); g.fill(); }
    if (k.d === 3) { g.save(); g.translate(0, -0.1 * s); starPath(g, 0.42 * s); g.fill(); g.restore(); }
  }
  // spars + outline
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, s * 0.035);
  g.beginPath(); g.moveTo(0, -s); g.lineTo(0, 0.9 * s); g.moveTo(-0.62 * s, -0.12 * s); g.lineTo(0.62 * s, -0.12 * s); g.stroke();
  kitePath(g, s); g.strokeStyle = col.dark; g.lineWidth = Math.max(1.5, s * 0.07); g.stroke();

  // eyes + mouth
  if (k.eyes) {
    const mood = o.mood || 'happy', ex = 0.2 * s, ey = -0.2 * s, er = 0.16 * s;
    let lx = 0, ly = 0;
    if (o.look) { const dx = o.look.x - x, dy = o.look.y - y, d = Math.hypot(dx, dy) || 1; lx = dx / d * er * 0.4; ly = dy / d * er * 0.4; }
    const blink = (t * 0.9 + seed) % 4 < 0.1;
    for (const sd of [-1, 1]) {
      if (mood === 'giggle' || blink) {
        g.strokeStyle = '#2b2d5c'; g.lineWidth = Math.max(1.5, s * 0.06); g.beginPath();
        g.arc(sd * ex, ey + er * 0.4, er * 0.8, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      } else {
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(sd * ex, ey, er, er * 1.1, 0, 0, TAU); g.fill();
        g.fillStyle = '#2b2d5c'; g.beginPath(); g.arc(sd * ex + lx, ey + ly, er * (mood === 'wow' ? 0.35 : 0.55), 0, TAU); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(sd * ex + lx - er * 0.15, ey + ly - er * 0.2, er * 0.16, 0, TAU); g.fill();
      }
      g.fillStyle = 'rgba(255,90,140,0.45)'; g.beginPath(); g.ellipse(sd * ex * 1.45, ey + er * 1.9, er * 0.7, er * 0.4, 0, 0, TAU); g.fill();
    }
    g.strokeStyle = '#2b2d5c'; g.fillStyle = '#2b2d5c'; g.lineWidth = Math.max(1.5, s * 0.055);
    const my = 0.12 * s;
    g.beginPath();
    if (mood === 'sad') { g.arc(0, my + 0.1 * s, 0.1 * s, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      g.fillStyle = '#7fd0ff'; g.beginPath(); g.ellipse(ex * 1.2, ey + er * 2.2 + (t * 40 % 20) * s / 100, er * 0.3, er * 0.5, 0, 0, TAU); g.fill(); }
    else if (mood === 'giggle' || mood === 'wow') { g.ellipse(0, my, 0.1 * s, mood === 'wow' ? 0.1 * s : 0.07 * s, 0, 0, TAU); g.fill(); }
    else { g.arc(0, my - 0.03 * s, 0.1 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  }
  g.restore();
}

// ----- background: sky, sun, clouds, wind, sea, sand, bunting -----
export const clouds = Array.from({ length: 7 }, () => ({ x: rand(0, 1.3), y: rand(0.04, 0.5), s: rand(0.6, 1.3), v: rand(0.004, 0.012) }));
export function drawBg(g, W, H, t) {
  const hz = H * 0.8;
  g.fillStyle = g.linearGradient(0, 0, 0, hz, [[0, '#4fb3ff'], [1, '#cdf2ff']]); g.fillRect(0, 0, W, H);
  // sun
  const sr = Math.min(W, H) * 0.07, sx = W * 0.88, sy = H * 0.13;
  g.save(); g.translate(sx, sy); g.rotate(t * 0.2); g.fillStyle = '#ffe66b';
  for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.beginPath(); g.moveTo(sr * 1.15, -sr * 0.12); g.lineTo(sr * 1.6, 0); g.lineTo(sr * 1.15, sr * 0.12); g.fill(); }
  g.restore();
  g.fillStyle = '#ffd93b'; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
  // clouds
  for (const c of clouds) {
    const cx = ((c.x + t * c.v) % 1.3 - 0.15) * W, cy = c.y * H, r = Math.min(W, H) * 0.045 * c.s;
    g.fillStyle = '#fff';
    for (const [dx, dy, rad] of [[0, 0, 1], [1.1, 0.2, 0.8], [-1.1, 0.25, 0.7], [0.4, -0.5, 0.8], [-0.4, -0.3, 0.7]]) { g.beginPath(); g.arc(cx + dx * r, cy + dy * r, rad * r, 0, TAU); g.fill(); }
  }
  // wind streaks
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const x = ((t * 0.12 + i * 0.27) % 1.3 - 0.15) * W, y = H * (0.2 + i * 0.13);
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y - 14, x + 80, y + 14, x + 120, y);
    g.arc(x + 120, y - 8, 8, Math.PI / 2, -Math.PI); g.stroke();
  }
  // sea
  g.fillStyle = g.linearGradient(0, hz, 0, H * 0.9, [[0, '#35d0ea'], [1, '#1c9fd6']]); g.fillRect(0, hz, W, H - hz);
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2;
  for (let r = 0; r < 3; r++) {
    g.beginPath();
    for (let x = 0; x <= W; x += 12) { const y = hz + 10 + r * H * 0.03 + Math.sin(x * 0.03 + t * 1.5 + r) * 3; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  // sand with wavy edge
  g.fillStyle = '#ffe6a0'; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 10) g.lineTo(x, H * 0.9 + Math.sin(x * 0.02 + t) * 4);
  g.lineTo(W, H); g.fill();
  // bunting
  const sag = 22 + Math.sin(t * 1.3) * 5, by = H * 0.8;
  g.strokeStyle = '#8a5a2b'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, by); g.quadraticCurveTo(W / 2, by + sag * 2, W, by); g.stroke();
  const nf = Math.max(8, Math.round(W / 46));
  for (let i = 1; i < nf; i++) {
    const u = i / nf, px = u * W;
    const qy = (1 - u) * (1 - u) * by + 2 * (1 - u) * u * (by + sag * 2) + u * u * by;
    g.fillStyle = COLORS[i % 6].main; g.beginPath(); g.moveTo(px - 9, qy); g.lineTo(px + 9, qy); g.lineTo(px, qy + 20); g.fill();
  }
}

// ----- Copybot: overconfident robot painter. (x,y) = ground centre, u = size -----
export function drawCopybot(g, x, y, u, t, o = {}) {
  const mood = o.mood || 'smug', paint = o.paint || 0, bob = Math.sin(t * 3) * 0.03 * u + (o.squash || 0) * u;
  g.save(); g.translate(x, y - bob); g.lineJoin = 'round'; g.lineCap = 'round';
  const metal = '#9fb4c9', metalD = '#4d6580', ink = '#2b2d5c';
  const R = (a, b, w, h, r, fill, stroke) => { rr(g, a * u, b * u, w * u, h * u, r * u); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = u * 0.07; g.stroke(); } };
  // treads
  R(-0.75, -0.32, 1.5, 0.32, 0.14, '#3b4a5e');
  g.fillStyle = '#c3d0de'; for (const wx of [-0.45, 0, 0.45]) { g.beginPath(); g.arc(wx * u, -0.16 * u, 0.12 * u, 0, TAU); g.fill(); }
  // left arm on hip
  g.strokeStyle = metalD; g.lineWidth = u * 0.16; g.beginPath(); g.moveTo(-0.6 * u, -1.15 * u); g.lineTo(-0.98 * u, -0.9 * u); g.lineTo(-0.6 * u, -0.7 * u); g.stroke();
  // body
  R(-0.62, -1.4, 1.24, 1.1, 0.16, metal, metalD);
  R(-0.4, -1.22, 0.8, 0.55, 0.1, '#dbe6f1');
  g.save(); g.translate(0, -0.94 * u); g.fillStyle = '#ffd93b'; starPath(g, 0.17 * u); g.fill(); g.restore();
  for (const [dx, dy, c] of [[-0.45, -0.5, '#ff4d5e'], [0.48, -0.42, '#3a9bff'], [0.3, -0.62, '#3ecf6e']]) { g.fillStyle = c; g.beginPath(); g.ellipse(dx * u, dy * u, 0.1 * u, 0.07 * u, 0.5, 0, TAU); g.fill(); }
  // neck + head
  R(-0.12, -1.55, 0.24, 0.2, 0.04, metalD);
  R(-0.55, -2.38, 1.1, 0.85, 0.2, '#b9cde0', metalD);
  // antenna
  g.strokeStyle = metalD; g.lineWidth = u * 0.06; g.beginPath(); g.moveTo(0.35 * u, -2.35 * u); g.lineTo(0.45 * u, -2.75 * u); g.stroke();
  g.fillStyle = Math.sin(t * 6) > 0 ? '#ff4d5e' : '#ff9aa4'; g.beginPath(); g.arc(0.45 * u, -2.78 * u, 0.09 * u, 0, TAU); g.fill();
  // beret
  g.save(); g.translate(-0.05 * u, -2.4 * u); g.rotate(-0.15); g.fillStyle = '#e8384f'; g.beginPath(); g.ellipse(0, 0, 0.58 * u, 0.2 * u, 0, 0, TAU); g.fill();
  g.fillRect(-0.04 * u, -0.3 * u, 0.08 * u, 0.12 * u); g.restore();
  // eyes
  const look = o.look ? clamp((o.look.x - x) / (u * 6), -1, 1) * 0.06 * u : 0;
  for (const sd of [-1, 1]) {
    R(sd * 0.27 - 0.17, -2.14, 0.34, 0.3, 0.08, '#fff', ink);
    if (mood === 'lucky') { g.save(); g.translate(sd * 0.27 * u, -1.99 * u); g.fillStyle = '#ffb800'; starPath(g, 0.14 * u); g.fill(); g.restore(); }
    else { g.fillStyle = ink; g.beginPath(); g.arc(sd * 0.27 * u + look, -1.99 * u, 0.07 * u, 0, TAU); g.fill(); }
    // smug eyebrows, inner end lower
    g.strokeStyle = ink; g.lineWidth = u * 0.07; g.beginPath();
    if (mood === 'lucky') { g.moveTo(sd * 0.43 * u, -2.3 * u); g.lineTo(sd * 0.12 * u, -2.3 * u); }
    else { g.moveTo(sd * 0.45 * u, -2.27 * u); g.lineTo(sd * 0.1 * u, -2.17 * u); }
    g.stroke();
  }
  // big grin
  g.fillStyle = ink; g.beginPath(); g.arc(0, -1.78 * u, 0.3 * u, 0, Math.PI); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.fillRect(-0.26 * u, -1.78 * u, 0.52 * u, 0.07 * u);
  // painting arm
  const a = mood === 'paint' || paint > 0 ? -0.9 + Math.sin(paint * 14) * 0.6 : 0.7;
  const hx = 0.62 * u + Math.cos(a) * 0.6 * u, hy = -1.15 * u + Math.sin(a) * 0.6 * u;
  g.strokeStyle = metalD; g.lineWidth = u * 0.16; g.beginPath(); g.moveTo(0.6 * u, -1.15 * u); g.lineTo(hx, hy); g.stroke();
  g.strokeStyle = '#a0662b'; g.lineWidth = u * 0.07; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a - 0.5) * 0.55 * u, hy + Math.sin(a - 0.5) * 0.55 * u); g.stroke();
  g.fillStyle = o.brush || '#ff4d5e'; g.beginPath(); g.arc(hx + Math.cos(a - 0.5) * 0.6 * u, hy + Math.sin(a - 0.5) * 0.6 * u, 0.1 * u, 0, TAU); g.fill();
  g.restore();
}

// ----- lever. (x,y) = ground centre of the base, u = size. pull 0 (up) .. 1 (down) -----
export function leverGeom(x, y, u, pull) {
  const px = x - 0.1 * u, py = y - 0.55 * u, L = 1.2 * u, a = lerp(-55, 35, pull) * Math.PI / 180;
  return { px, py, L, bx: px + Math.cos(a) * L, by: py + Math.sin(a) * L,
    top: py + Math.sin(-55 * Math.PI / 180) * L, bottom: py + Math.sin(35 * Math.PI / 180) * L };
}
export function drawLever(g, x, y, u, pull, shake) {
  g.save(); g.translate((Math.random() - 0.5) * shake * u * 0.3, (Math.random() - 0.5) * shake * u * 0.3);
  const L = leverGeom(x, y, u, pull);
  rr(g, x - 0.55 * u, y - 0.7 * u, 1.1 * u, 0.7 * u, 0.15 * u); g.fillStyle = '#5b6b84'; g.fill(); g.strokeStyle = '#2f3b52'; g.lineWidth = u * 0.07; g.stroke();
  rr(g, x - 0.35 * u, y - 0.6 * u, 0.5 * u, 0.12 * u, 0.06 * u); g.fillStyle = '#222b3d'; g.fill();
  g.lineCap = 'round'; g.strokeStyle = '#c9d3e0'; g.lineWidth = u * 0.14; g.beginPath(); g.moveTo(L.px, L.py); g.lineTo(L.bx, L.by); g.stroke();
  g.fillStyle = '#ff4d5e'; g.beginPath(); g.arc(L.bx, L.by, 0.3 * u, 0, TAU); g.fill(); g.strokeStyle = '#c92a42'; g.lineWidth = u * 0.06; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(L.bx - 0.1 * u, L.by - 0.1 * u, 0.08 * u, 0, TAU); g.fill();
  g.fillStyle = '#3b4a5e'; g.beginPath(); g.arc(L.px, L.py, 0.12 * u, 0, TAU); g.fill();
  g.restore();
}
