import gsap from 'gsap';
// ---------- tiny helpers: math, tweens, particles, text ----------
export const TAU = Math.PI * 2;
export const FONT = '"Baloo 2","Trebuchet MS","Comic Sans MS",system-ui,sans-serif';

export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = n => Math.floor(Math.random() * n);
export const pick = arr => arr[randInt(arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const Ease = {
  linear: t => t,
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  back: t => { const c = 2.70158; return 1 + c * Math.pow(t - 1, 3) + (c - 1) * Math.pow(t - 1, 2); },
  elastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1,
};

// ---- tweens (GSAP): tween(obj, {x: 10}, seconds, easeFn, delaySeconds, onDone) ----
export const EASE_NAMES = new Map();
export function registerEases() {
  EASE_NAMES.set(Ease.linear, 'none'); EASE_NAMES.set(Ease.out, 'power3.out'); EASE_NAMES.set(Ease.in, 'power3.in');
  EASE_NAMES.set(Ease.back, 'back.out(2.2)'); EASE_NAMES.set(Ease.elastic, 'elastic.out(1,0.4)');
}
registerEases();
export function tween(obj, to, dur = 0.4, ease = Ease.out, delay = 0, done = null) {
  gsap.to(obj, Object.assign({}, to, { duration: dur, ease: EASE_NAMES.get(ease) || 'power3.out', delay, onComplete: done || undefined, overwrite: false }));
}
export function killTweens() { gsap.globalTimeline.clear(); }

// ---- drawing helpers ----
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
}
export function starPath(g, r, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * inner : r;
    g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.closePath();
}
export function heartPath(g, s) {
  g.beginPath();
  g.moveTo(0, s * 0.35);
  g.bezierCurveTo(-s, -s * 0.2, -s * 0.5, -s, 0, -s * 0.4);
  g.bezierCurveTo(s * 0.5, -s, s, -s * 0.2, 0, s * 0.35);
}
export function txt(g, s, x, y, size, fill = '#2b2d5c', align = 'center', stroke = '#fff') {
  g.text(s, x, y, size, fill, align, stroke);
}

// ---- particles: puffs, splats, confetti, hearts, popping text ----
export const parts = [];
export function addPart(p) {
  const o = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, gy: 0, life: 1, age: 0, size: 6, color: '#fff', rot: 0, vr: 0, type: 'dot' }, p);
  if (p.delay) o.age = -p.delay;
  parts.push(o);
  if (parts.length > 700) parts.shift();
  return o;
}
export function puff(x, y, color = '#fff', n = 7) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(30, 120);
    addPart({ type: 'puff', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rand(0.4, 0.7), size: rand(7, 15), color });
  }
}
export function burst(x, y, color, n = 10, speed = 220) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(speed * 0.3, speed);
    addPart({ type: 'dot', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, gy: 500, life: rand(0.4, 0.8), size: rand(3, 7), color });
  }
}
export function splat(x, y, color, size = 20, delay = 0) {
  const drops = [];
  for (let i = 0; i < 9; i++) drops.push({ a: rand(0, TAU), d: rand(0.8, 1.9), r: rand(0.12, 0.35) });
  addPart({ type: 'splat', x, y, life: 0.9, size, color, drops, delay });
}
export function confetti(x, y, n = 40, rain = false) {
  const cols = ['#ff4d5e', '#ff9a2e', '#ffd93b', '#3ecf6e', '#3a9bff', '#ff7ac8', '#9b5cf0'];
  for (let i = 0; i < n; i++) {
    addPart({
      type: 'conf', x: rain ? rand(0, x) : x, y: rain ? rand(-80, 0) : y,
      vx: rain ? rand(-40, 40) : rand(-260, 260), vy: rain ? rand(60, 160) : rand(-520, -150),
      gy: 380, life: rand(2, 3.2), size: rand(6, 11), color: pick(cols), rot: rand(0, TAU), vr: rand(-8, 8), delay: rain ? rand(0, 1.5) : 0,
    });
  }
}
export function hearts(x, y, n = 3) {
  for (let i = 0; i < n; i++)
    addPart({ type: 'heart', x: x + rand(-20, 20), y, vx: rand(-30, 30), vy: rand(-120, -70), life: rand(0.8, 1.2), size: rand(8, 13), color: '#ff5d8f', delay: i * 0.08 });
}
export function popText(s, x, y, color = '#ff4d5e', size = 34) {
  addPart({ type: 'text', text: s, x, y, vy: -45, life: 1.3, size, color });
}
export function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.age += dt;
    if (p.age < 0) continue;
    if (p.age >= p.life) { parts.splice(i, 1); continue; }
    p.vy += p.gy * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    if (p.type === 'puff') { p.vx *= 0.94; p.vy *= 0.94; }
  }
}
export function drawParts(g) {
  for (const p of parts) {
    if (p.age < 0) continue;
    const k = p.age / p.life;
    g.save(); g.translate(p.x, p.y);
    if (p.type === 'dot') {
      g.globalAlpha = 1 - k; g.fillStyle = p.color; g.beginPath(); g.arc(0, 0, p.size * (1 - k * 0.5), 0, TAU); g.fill();
    } else if (p.type === 'puff') {
      g.globalAlpha = 0.8 * (1 - k); g.fillStyle = p.color; g.beginPath(); g.arc(0, 0, p.size * (1 + k * 1.5), 0, TAU); g.fill();
    } else if (p.type === 'splat') {
      const grow = Ease.out(Math.min(1, k * 4));
      g.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; g.fillStyle = p.color;
      g.beginPath(); g.arc(0, 0, p.size * 0.6 * grow, 0, TAU); g.fill();
      for (const d of p.drops) {
        g.beginPath(); g.arc(Math.cos(d.a) * p.size * d.d * grow, Math.sin(d.a) * p.size * d.d * grow, p.size * d.r * grow, 0, TAU); g.fill();
      }
    } else if (p.type === 'conf') {
      g.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1; g.rotate(p.rot);
      g.scale(1, Math.sin(p.age * 8 + p.rot)); g.fillStyle = p.color; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.type === 'heart') {
      g.globalAlpha = 1 - k * k; g.fillStyle = p.color; heartPath(g, p.size * (0.6 + Ease.back(Math.min(1, k * 3)) * 0.4)); g.fill();
    } else if (p.type === 'text') {
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const sc = Ease.back(Math.min(1, k * 5));
      g.scale(sc, sc); txt(g, p.text, 0, 0, p.size, p.color);
    }
    g.restore();
  }
}
