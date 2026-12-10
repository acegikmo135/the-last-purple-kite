// ---------------------------------------------------------------------------
// main.js - starts everything: sea, input (touch / mouse / keyboard), the loop.
// ---------------------------------------------------------------------------
import { Flock, summary } from './sim.js';
import { Renderer, PALETTES } from './draw.js';
import { createAudio } from './audio.js';
import { initUI, ui } from './ui.js';
import { makeScenes } from './scenes.js';
const gsap = window.gsap;

const canvas = document.getElementById('sea');
const params = new URLSearchParams(location.search);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 500;

const r = new Renderer(canvas); r.reduce = reduce; r.lite = coarse;
const defaultCount = coarse ? 110 : 170;
const flock = new Flock({ count: defaultCount, seed: (Math.random() * 1e9) | 0 });
const audio = createAudio();

// everything the scenes are allowed to touch
const app = {
  flock, r, audio, ui, reduce, coarse, defaultCount, maxCount: coarse ? 300 : 500, palettes: PALETTES.length,
  W: 0, H: 0, scale: 1, sel: -1, overlay: null, info: null, rings: null, sharkScale: 1,
  sum: { polarization: 0, spread: 0, cx: 300, cy: 300 },
  toScreen: (x, y) => ({ x: x * r.scale, y: y * r.scale }),
  setSel(i) { app.sel = i; },
  setOverlay(o) { app.overlay = o; },
  setSharkScale(s) { app.sharkScale = s; },
  setRules(w, secs = 0.6) { for (const k in w) { gsap.killTweensOf(flock.rules, k); gsap.to(flock.rules, { [k]: w[k], duration: secs, ease: 'power2.out' }); } },
  centerFish() { let best = 0, bd = 1e9; for (let i = 0; i < flock.n; i++) { const d = Math.hypot(flock.x[i] - flock.ww / 2, flock.y[i] - flock.wh / 2); if (d < bd) { bd = d; best = i; } } return best; },
  zoomPulse() { if (reduce) return; gsap.fromTo(canvas, { scale: 1 }, { scale: 1.05, duration: 0.4, yoyo: true, repeat: 1, ease: 'sine.inOut', clearProps: 'transform' }); },
  sparkleBurst(n) { for (let i = 0; i < n; i++) setTimeout(() => r.sparkle(Math.random() * app.W, Math.random() * app.H * 0.8, 14, 50), i * 160); },
  saveImage,
};

// ---------------------------------------------------------------- size
// how far a fish can see: about 2.2x the average gap between fish (so a sparse phone sea still flocks)
function tuneVision() { flock.p.vision = Math.max(70, Math.min(170, Math.sqrt(flock.ww * flock.wh / flock.n) * 2.2)); }
function resize() {
  const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  app.W = W; app.H = H; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  r.resize(W, H, dpr); app.scale = r.scale; flock.setWorld(W / r.scale, H / r.scale); tuneVision();
  if (scene && scene.resize) scene.resize();
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 150));

// ---------------------------------------------------------------- scenes
let scenes = [], scene = null, cur = -1, busy = false;
async function go(i) {
  if (busy) return; busy = true;
  audio.fadeTo(0.3, 0.3); if (scene) await ui.fade(true, 0.35);
  if (scene && scene.exit) scene.exit();
  gsap.killTweensOf(canvas); gsap.set(canvas, { clearProps: 'transform' });
  cur = i; scene = scenes[i]; ui.setDots(i); app.setSel(-1); scene.enter();
  ui.fade(false, 0.5); audio.fadeTo(1, 0.6); busy = false;
}

// ---------------------------------------------------------------- sharks (= fingers, mice, arrow keys)
const pointers = new Map();
function addShark(id, x, y) {
  const p = { id, x, y, sx: x, sy: y, size: 0, angle: 0, down: performance.now(), moved: 0 };
  pointers.set(id, p); gsap.to(p, { size: 1, duration: 0.25, ease: 'back.out(2)' }); return p;
}
function dropShark(p) { gsap.to(p, { size: 0, duration: 0.3, onComplete: () => pointers.delete(p.id) }); p.gone = true; }

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  const p = addShark(e.pointerId, e.clientX, e.clientY);
  r.ripple(p.x, p.y); r.popBubbles(p.x, p.y, 5); audio.play('whoosh', { minGap: 300, vary: false });
  if (scene && scene.touch) scene.touch(p);
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if (!p || p.gone) return;
  p.moved += Math.hypot(e.clientX - p.x, e.clientY - p.y); p.x = e.clientX; p.y = e.clientY;
});
const lift = e => {
  const p = pointers.get(e.pointerId); if (!p) return;
  if (e.type === 'pointerup' && performance.now() - p.down < 320 && p.moved < 14 && scene && scene.selectable) tapFish(p.x, p.y);
  dropShark(p);
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// tapping near a fish = "look at this one" (the teaching diagram follows it)
function tapFish(x, y) {
  const wx = x / r.scale, wy = y / r.scale; let best = -1, bd = 32;
  for (let i = 0; i < flock.n; i++) { const d = Math.hypot(flock.x[i] - wx, flock.y[i] - wy); if (d < bd) { bd = d; best = i; } }
  if (best >= 0) { app.setSel(best); audio.play('pop'); r.sparkle(x, y, 6, 14); ui.live('Fish selected'); }
}

// keyboard: arrow keys steer a shark
const keys = new Set();
addEventListener('keydown', e => {
  if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); if (!pointers.has('kb')) { const p = addShark('kb', app.W / 2, app.H / 2); r.ripple(p.x, p.y); } }
  else if ((e.key === ' ' || e.key === 'Enter') && document.activeElement === document.body && ui.nextVisible()) { e.preventDefault(); document.getElementById('nextBtn').click(); }
});
addEventListener('keyup', e => { keys.delete(e.key); if (!keys.size && pointers.has('kb')) dropShark(pointers.get('kb')); });

// ---------------------------------------------------------------- save a picture of your flock
async function saveImage() {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const sh = H - 220, sw = canvas.width, shh = canvas.height, k = Math.max(W / sw, sh / shh);
  g.save(); g.beginPath(); g.rect(0, 0, W, sh); g.clip();
  g.drawImage(canvas, (W - sw * k) / 2, (sh - shh * k) / 2, sw * k, shh * k); g.restore();
  const bar = g.createLinearGradient(0, sh, 0, H); bar.addColorStop(0, '#0d4d8a'); bar.addColorStop(1, '#082f57'); g.fillStyle = bar; g.fillRect(0, sh, W, 220);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '800 78px ui-rounded, "Trebuchet MS", system-ui, sans-serif'; g.fillText('My flock', W / 2, sh + 78);
  g.fillStyle = '#ffe27a'; g.font = '800 40px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
  g.fillText(flock.n + ' fish  ·  3 simple rules  ·  0 leaders', W / 2, sh + 150);
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '800 28px ui-rounded, "Trebuchet MS", system-ui, sans-serif'; g.fillText('Three Rules Make a Flock', W / 2, sh + 196);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  const file = new File([blob], 'my-flock.png', { type: 'image/png' });
  audio.play('sparkle'); ui.live('Picture saved');
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'My flock' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-flock.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------------------------------------------------------------- the loop
let last = performance.now(), ema = 16.7, frames = 0, sumT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; ema += (dt * 1000 - ema) * 0.05; frames++;

  // sharks follow fingers smoothly, then tell the flock where they are
  const list = [];
  if (keys.size && pointers.has('kb')) {
    const p = pointers.get('kb'), sp = 420 * dt;
    if (keys.has('ArrowLeft')) p.x -= sp; if (keys.has('ArrowRight')) p.x += sp; if (keys.has('ArrowUp')) p.y -= sp; if (keys.has('ArrowDown')) p.y += sp;
    p.x = Math.max(0, Math.min(app.W, p.x)); p.y = Math.max(0, Math.min(app.H, p.y));
  }
  flock.sharks.length = 0;
  for (const p of pointers.values()) {
    const ox = p.sx, oy = p.sy; p.sx += (p.x - p.sx) * Math.min(1, dt * 14); p.sy += (p.y - p.sy) * Math.min(1, dt * 14);
    const mx = p.sx - ox, my = p.sy - oy; if (Math.hypot(mx, my) > 0.6) { let da = Math.atan2(my, mx) - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da)); p.angle += da * Math.min(1, dt * 10); }
    list.push({ x: p.sx, y: p.sy, size: p.size, angle: p.angle, scale: app.sharkScale });
    if (p.size > 0.15 && !p.gone || p.size > 0.4) flock.sharks.push({ x: p.sx / r.scale, y: p.sy / r.scale, r: 95 * app.sharkScale * (0.5 + 0.5 * p.size) });
  }

  if (frames % 30 === 0) tuneVision();
  flock.step(dt);
  sumT += dt; if (sumT > 0.1) { sumT = 0; app.sum = summary(flock); if (document.getElementById('meter').style.display !== 'none') ui.setMeter(app.sum.polarization); }
  app.info = app.overlay && app.sel >= 0 ? flock.inspect(app.sel) : null;
  if (scene && scene.update) scene.update(dt);
  r.draw(dt, { flock, sel: app.overlay ? app.sel : -1, overlay: app.overlay, info: app.info, rings: app.rings, sharks: list });

  // too slow? quietly use fewer fish / simpler fish (never more)
  if (frames % 90 === 0 && ema > 26) { if (!r.lite) r.lite = true; else if (flock.n > 70) { flock.setCount(flock.n * 0.85); app.maxCount = Math.min(app.maxCount, flock.n); } }
}

// ---------------------------------------------------------------- go!
scenes = makeScenes(app);
ui.buildDots(scenes.length); ui.setMuteIcon(audio.muted);
initUI({
  next: () => go(Math.min(cur + 1, scenes.length - 1)),
  again: () => { ui.showEnd(false); go(0); },
  mute: () => ui.setMuteIcon(audio.toggleMute()),
  start: () => { audio.start(); ui.hideStart(); go(0); },
});
resize(); requestAnimationFrame(frame);
if (params.has('skip')) { ui.hideStart(); document.getElementById('start').hidden = true; go(Math.min(Math.max(+params.get('scene') || 0, 0), scenes.length - 1)); }
window.__flock = { go, app, fps: () => 1000 / ema, scene: () => cur };
