import { TAU, FONT, rand, randInt, pick, clamp, lerp, Ease, tween, rr, starPath, txt, puff, splat } from './util.js';
import { COLORS, SKY_SIZE, nextSky, countColor, makeKite } from './sim.js';
import { drawKite, drawCopybot, drawLever, leverGeom } from './art.js';
import { Sound } from './sound.js';
import { view, area } from './state.js';
// ---------- the Copybot machine: board of 30 kites + lever + histogram ----------
// Used by scenes 3, 4, 5 and 6. The rules live in nextSky() (sim.js); this is just the show.
export class Machine {
  constructor(o) {
    this.original = o.original;       // the real sky
    this.tracked = o.tracked;         // colour index of the rare kite
    this.colors = o.colors;           // colour indexes shown in the histogram
    this.maxGen = o.maxGen || 0;      // 0 = no limit
    this.showReal = !!o.showReal;     // highlight cells that will be real
    this.onPull = o.onPull || null;
    this.realCount = o.realCount || 0;
    this.reset();
  }
  reset() {
    this.sky = this.original.slice(); this.gen = 0; this.cool = 0; this.auto = false; this.pulling = false;
    this.lastReal = 0; this.slots = this.sky.map(() => ({ a: 1, w: 0 }));
    this.lever = { pull: 0, shake: 0 }; this.drag = false; this.fired = false;
    this.paint = 0; this.bubble = ''; this.bubbleT = 0; this.mood = 'smug'; this.squash = { v: 0 };
    this.bars = this.colors.map(c => countColor(this.sky, c)); this.scaleMax = 6;
    this.seen = this.colors.map(c => countColor(this.sky, c) > 0);
    this.idle = 0; this.starPulse = { v: 0 }; this.brush = '#ff4d5e'; this.gone = false;
  }
  count() { return countColor(this.sky, this.tracked); }
  canPull() { return !this.pulling && this.cool <= 0 && !(this.maxGen && this.gen >= this.maxGen); }
  say(s, secs = 1.3, mood = 'smug') { this.bubble = s; this.bubbleT = secs; this.mood = mood; }

  layout() {
    const { W, H } = view, A = area(), land = W > H * 1.1, ui = 34, histH = clamp(A.h * 0.2, 54, 96);
    let bw, bh, bx, by, cx, lx, gy, u;
    if (land) {
      bh = A.h - histH - ui - 16; bw = bh * 1.2; if (bw > W * 0.52) { bw = W * 0.52; bh = bw / 1.2; }
      bx = W / 2 - bw / 2; by = A.y + ui + (A.h - ui - histH - 16 - bh) / 2;
      u = Math.min(bx * 0.36, A.h * 0.17); cx = bx / 2; lx = (bx + bw + W) / 2 - 0.2 * u; gy = by + bh / 2 + 1.35 * u;
    } else {
      bw = W * 0.92; bh = bw / 1.2; if (bh > A.h * 0.5) { bh = A.h * 0.5; bw = bh * 1.2; }
      bx = W / 2 - bw / 2; by = A.y + ui;
      const free = A.y + A.h - (by + bh + histH + 18);
      u = clamp(Math.min(W * 0.11, free / 2.9), 24, 90); cx = W * 0.27; lx = W * 0.72; gy = A.y + A.h - 4;
    }
    return { bx, by, bw, bh, histY: by + bh + 14, histH, cx, lx, gy, u, ui };
  }

  // ---- one generation ----
  animatePull() {
    if (!this.canPull()) { this.lever.shake = 0.3; return; }
    this.pulling = true;
    tween(this.lever, { pull: 1 }, 0.1, Ease.in, 0, () => {
      this.pulling = false; this.trigger();
      tween(this.lever, { pull: 0 }, 0.45, Ease.elastic);
    });
  }
  trigger() {
    if (!this.canPull()) return false;
    const fast = this.auto, before = this.count(), L = this.layout();
    this.sky = nextSky(this.sky, this.original, this.realCount);
    this.gen++; this.lastReal = this.realCount; this.idle = 0;
    this.cool = fast ? 0.22 : 0.65; this.paint = fast ? 0.3 : 0.75; this.lever.shake = fast ? 0.15 : 0.5;
    this.brush = COLORS[pick(this.sky).c].main; this.bubbleT = 0; this.mood = 'smug';
    if (!fast || this.gen % 2 === 0) Sound.clunk();
    Sound.splat();
    this.slots.forEach((s, i) => { s.a = 0; tween(s, { a: 1 }, fast ? 0.18 : 0.38, Ease.back, fast ? 0 : i * 0.02); });
    const cw = L.bw / 6, ch = L.bh / 5;
    for (let k = 0; k < (fast ? 3 : 10); k++) {
      const i = randInt(SKY_SIZE);
      splat(L.bx + (i % 6 + 0.5) * cw, L.by + (Math.floor(i / 6) + 0.5) * ch, COLORS[this.sky[i].c].main, cw * 0.3, fast ? 0 : k * 0.04);
    }
    this.starPulse.v = 0; tween(this.starPulse, { v: 1 }, 0.5, Ease.elastic);
    this.seen = this.seen.map((s, i) => s || countColor(this.sky, this.colors[i]) > 0);
    const after = this.count();
    if (this.onPull) this.onPull({ before, after, gen: this.gen, m: this });
    return true;
  }
  setAuto(v) { this.auto = v; }

  update(dt) {
    this.cool -= dt; this.paint = Math.max(0, this.paint - dt); this.bubbleT -= dt; this.idle += dt;
    this.lever.shake = Math.max(0, this.lever.shake - dt);
    if (this.auto) {
      if (this.canPull()) {
        tween(this.lever, { pull: 1 }, 0.06, Ease.out, 0, () => tween(this.lever, { pull: 0 }, 0.14, Ease.out));
        this.trigger();
      } else if (this.maxGen && this.gen >= this.maxGen) { this.auto = false; if (this.onAutoStop) this.onAutoStop(); }
    }
    this.colors.forEach((c, i) => { this.bars[i] += (countColor(this.sky, c) - this.bars[i]) * Math.min(1, dt * 10); });
    const mx = Math.max(6, ...this.colors.map(c => countColor(this.sky, c)));
    this.scaleMax += (mx - this.scaleMax) * Math.min(1, dt * 5);
  }

  // ---- drawing ----
  draw(g, t) {
    const { W } = view, L = this.layout(), { bx, by, bw, bh, u } = L, cw = bw / 6, ch = bh / 5;
    const shake = this.paint > 0 ? (Math.random() - 0.5) * 3 * this.paint : 0;
    g.save(); g.translate(shake, 0);
    // frame + painting
    rr(g, bx - 10, by - 10, bw + 20, bh + 20, 18); g.fillStyle = '#c98a4b'; g.fill(); g.strokeStyle = '#8a5a2b'; g.lineWidth = 5; g.stroke();
    rr(g, bx, by, bw, bh, 10); g.fillStyle = g.linearGradient(0, by, 0, by + bh, [[0, '#bfe9ff'], [1, '#eafaff']]); g.fill();
    if (this.showReal) for (let i = 0; i < this.realCount; i++) {
      rr(g, bx + (i % 6) * cw + 2, by + Math.floor(i / 6) * ch + 2, cw - 4, ch - 4, 8);
      g.fillStyle = `rgba(255,205,40,${0.4 + Math.sin(t * 4) * 0.08})`; g.fill();
    }
    const s = Math.min(cw, ch) * 0.3;
    this.sky.forEach((k, i) => {
      const sl = this.slots[i], a = Math.max(0, sl.a);
      const wob = sl.w > 0 ? Math.sin(t * 30) * 0.3 * sl.w : undefined;
      if (a > 0.01) drawKite(g, bx + (i % 6 + 0.5) * cw, by + (Math.floor(i / 6) + 0.45) * ch, s * a, k, t, { tailN: 2, seed: i, rot: wob, mood: k.eyes && this.gone ? 'sad' : 'happy' });
      if (sl.w > 0) sl.w = Math.max(0, sl.w - 0.03);
    });
    g.restore();

    // row above the board: tracker (left), five stars (centre), generation (right)
    const ty = by - L.ui / 2 - 6, cnt = this.count();
    g.save(); g.globalAlpha = cnt ? 1 : 0.45;
    drawKite(g, bx + 14, ty + 2, 11, makeKite(this.tracked, 0, true), t, { tailN: 0, rot: 0, mood: cnt ? 'happy' : 'sad' }); g.restore();
    txt(g, '×' + cnt, bx + 32, ty, 22, cnt ? '#2b2d5c' : '#c92a42', 'left');
    const sp = 1 + this.starPulse.v * 0 + (1 - this.starPulse.v) * 0.0;
    for (let i = 0; i < 5; i++) { g.save(); g.translate(W / 2 + (i - 2) * 24, ty); const sc = this.gen ? 1 + (1 - this.starPulse.v) * 0.5 : 0.6; g.scale(sc, sc); g.fillStyle = this.gen ? '#ffc400' : '#d8d8d8'; g.strokeStyle = '#a87a00'; g.lineWidth = 1.5; starPath(g, 10); g.fill(); g.stroke(); g.restore(); }
    txt(g, this.maxGen ? `Gen ${this.gen}/${this.maxGen}` : `Gen ${this.gen}`, bx + bw, ty, 22, '#2b2d5c', 'right');
    if (this.maxGen) {  // progress segments under the frame
      const sw = bw / this.maxGen;
      for (let i = 0; i < this.maxGen; i++) { rr(g, bx + i * sw + 1, by + bh + 12, sw - 2, 6, 3); g.fillStyle = i < this.gen ? '#3ecf6e' : 'rgba(0,0,0,0.15)'; g.fill(); }
    }

    // histogram: one bar per colour, empty dashed slot when a colour vanished
    const hy = L.histY + (this.maxGen ? 10 : 0), hh = L.histH - 22 - (this.maxGen ? 10 : 0), n = this.colors.length, sw = bw / n;
    this.colors.forEach((c, i) => {
      const cx = bx + (i + 0.5) * sw, bwid = sw * 0.5, v = this.bars[i], h = Math.max(0, v / this.scaleMax * hh), tr = c === this.tracked;
      if (this.seen[i] && countColor(this.sky, c) === 0 && v < 0.2) {
        g.strokeStyle = tr ? '#c92a42' : 'rgba(0,0,0,0.3)'; g.lineWidth = 2; rr(g, cx - bwid / 2, hy + hh - 14, bwid, 14, 4); g.stroke();
      } else if (h > 0.5) {
        rr(g, cx - bwid / 2, hy + hh - h, bwid, h, 5); g.fillStyle = COLORS[c].main; g.fill();
        g.strokeStyle = tr ? '#fff' : COLORS[c].dark; g.lineWidth = tr ? 3 : 2; g.stroke();
        if (tr) { g.strokeStyle = '#ffc400'; g.lineWidth = 2; g.stroke(); }
      }
      const cc = countColor(this.sky, c);
      if (cc) txt(g, String(cc), cx, hy + hh - h - 10, 14, '#2b2d5c');
      g.save(); g.globalAlpha = cc ? 1 : 0.3; drawKite(g, cx, hy + hh + 10, Math.min(10, sw * 0.22), makeKite(c, 0, tr), t, { tailN: 0, rot: 0 }); g.restore();
    });

    // Copybot + lever
    const mood = this.bubbleT > 0 && this.mood === 'lucky' ? 'lucky' : this.paint > 0 ? 'paint' : 'smug';
    drawCopybot(g, L.cx, L.gy, u, t, { mood, paint: this.paint, brush: this.brush, squash: this.squash.v, look: { x: bx + bw / 2, y: by } });
    drawLever(g, L.lx, L.gy, u, this.lever.pull, this.lever.shake);
    // lever hint: bouncing arrow
    if (this.gen === 0 && this.idle > 1.5 && !this.drag) {
      const g2 = leverGeom(L.lx, L.gy, u, 0), bo = Math.sin(t * 6) * 6;
      g.strokeStyle = '#ffc400'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(g2.bx + u * 0.7 - 12, g2.by - u * 0.6 + k * 14 + bo); g.lineTo(g2.bx + u * 0.7, g2.by - u * 0.6 + 12 + k * 14 + bo); g.lineTo(g2.bx + u * 0.7 + 12, g2.by - u * 0.6 + k * 14 + bo); g.stroke(); }
    }
    // speech bubble
    if (this.bubbleT > 0 && this.bubble) {
      const fs = clamp(u * 0.42, 16, 30);
      const bwid = g.measure(this.bubble, fs) + 24, bxx = L.cx + u * 0.3, byy = L.gy - 3.2 * u;
      rr(g, bxx, byy - fs * 0.8, bwid, fs * 1.6, 14); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#2b2d5c'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.moveTo(bxx + 10, byy + fs * 0.8); g.lineTo(bxx - 6, byy + fs * 1.4); g.lineTo(bxx + 26, byy + fs * 0.8); g.fillStyle = '#fff'; g.fill();
      txt(g, this.bubble, bxx + bwid / 2, byy, fs, '#2b2d5c', 'center', null);
    }
  }

  // ---- input (returns true when the touch was used) ----
  down(x, y) {
    const L = this.layout(), u = L.u, g0 = leverGeom(L.lx, L.gy, u, 0);
    if (x > L.lx - 0.8 * u && x < L.lx + 1.8 * u && y > g0.top - 0.6 * u && y < L.gy + 0.4 * u) {
      this.drag = true; this.fired = false; this.downY = y; this.moved = 0; this.idle = 0; return true;
    }
    if (Math.abs(x - L.cx) < 1.1 * u && y < L.gy && y > L.gy - 2.8 * u) {
      Sound.beep(); this.say('Perfect!'); this.squash.v = 0.12; tween(this.squash, { v: 0 }, 0.5, Ease.elastic); puff(L.cx, L.gy - 2 * u, '#fff', 6); return true;
    }
    if (x > L.bx && x < L.bx + L.bw && y > L.by && y < L.by + L.bh) {
      const i = Math.floor((x - L.bx) / (L.bw / 6)) + 6 * Math.floor((y - L.by) / (L.bh / 5));
      this.slots[i].w = 1; Sound.pop(); puff(x, y, COLORS[this.sky[i].c].light, 5); if (this.sky[i].eyes) Sound.giggle(); return true;
    }
    return false;
  }
  move(x, y) {
    if (!this.drag) return;
    const L = this.layout(), g0 = leverGeom(L.lx, L.gy, L.u, 0);
    this.moved += 1;
    const gp = leverGeom(L.lx, L.gy, L.u, 0);
    this.lever.pull = clamp((y - gp.top) / (gp.bottom - gp.top), 0, 1);
    if (this.lever.pull >= 0.92 && !this.fired && this.canPull()) { this.fired = true; this.trigger(); }
  }
  up(x, y) {
    if (!this.drag) return;
    this.drag = false;
    const tap = Math.abs(y - this.downY) < 10;
    if (this.fired) tween(this.lever, { pull: 0 }, 0.45, Ease.elastic);
    else if (tap || this.lever.pull > 0.6) { this.animatePull(); }
    else tween(this.lever, { pull: 0 }, 0.35, Ease.elastic);
  }
}
