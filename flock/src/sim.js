// ---------------------------------------------------------------------------
// sim.js - the whole "flock" brain. Pure maths: no DOM, no drawing.
//
// Every fish follows only three rules, looking only at neighbours close to it:
//   1. SEPARATION  "don't crash"      steer away from fish that are too close
//   2. ALIGNMENT   "swim the same way" steer toward the neighbours' average heading
//   3. COHESION    "stay together"     steer toward the neighbours' average position
// There is no leader and no plan. Everything you see on screen emerges from these.
//
// Units: the sea is `ww` x `wh` world units. The renderer scales world -> pixels.
// ---------------------------------------------------------------------------

// small seedable random number generator, so tests (and replays) can repeat exactly
export function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULTS = {
  vision: 70,      // how far a fish can see its neighbours
  sepDist: 26,     // closer than this = "too close"
  cruise: 62,      // normal swimming speed
  maxSpeed: 165,   // top speed when scared by a shark
  minSpeed: 22,
  maxAcc: 300,     // how sharply a fish can steer (smooth turning)
  edge: 70,        // soft wall: fish turn back near the border
  fear: 2600,      // how hard a shark scares fish
  wander: 1,       // 0 = fish never wander on their own (used by tests)
};

const CAP = 700; // most fish we ever allow

export class Flock {
  constructor({ count = 100, ww = 800, wh = 600, seed = 1 } = {}) {
    this.rng = mulberry32(seed);
    this.ww = ww; this.wh = wh;
    this.x = new Float32Array(CAP); this.y = new Float32Array(CAP);
    this.vx = new Float32Array(CAP); this.vy = new Float32Array(CAP);
    this.hd = new Float32Array(CAP);    // heading (radians), for drawing
    this.turn = new Float32Array(CAP);  // smoothed turn rate, for drawing
    this.wa = new Float32Array(CAP);    // little random "wander" wobble
    this.scare = new Float32Array(CAP); // 0..1, how scared a fish is right now
    this.kind = new Uint8Array(CAP);    // colour index (0..7); 8 = golden
    this.n = 0;
    this.rules = { sep: 0, ali: 0, coh: 0 }; // weights 0..1.5 (0 = rule off)
    this.p = { ...DEFAULTS };
    this.sharks = [];                   // [{x, y, r}] in world units
    this.head = new Int32Array(1); this.next = new Int32Array(CAP);
    this.setCount(count);
  }

  setWorld(ww, wh) {
    this.ww = ww; this.wh = wh;
    for (let i = 0; i < this.n; i++) {
      this.x[i] = Math.min(Math.max(this.x[i], 5), ww - 5);
      this.y[i] = Math.min(Math.max(this.y[i], 5), wh - 5);
    }
  }

  _spawn(i, x, y, angle) {
    const sp = this.p.cruise * (0.8 + this.rng() * 0.4);
    this.x[i] = x; this.y[i] = y; this.vx[i] = Math.cos(angle) * sp; this.vy[i] = Math.sin(angle) * sp;
    this.hd[i] = angle; this.turn[i] = 0; this.wa[i] = 0; this.scare[i] = 0;
    this.kind[i] = i % 25 === 0 ? 8 : Math.floor(this.rng() * 8);
  }

  setCount(n) {
    n = Math.max(1, Math.min(CAP, Math.round(n)));
    for (let i = this.n; i < n; i++) this._spawn(i, this.rng() * this.ww, this.rng() * this.wh, this.rng() * Math.PI * 2);
    this.n = n;
  }

  // evenly spread over the sea, all heading in random directions
  spreadOut() {
    const n = this.n, cols = Math.ceil(Math.sqrt(n * this.ww / this.wh)), rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const cx = (i % cols + 0.5) / cols, cy = (Math.floor(i / cols) + 0.5) / rows;
      this._spawn(i, cx * this.ww + (this.rng() - 0.5) * 20, cy * this.wh + (this.rng() - 0.5) * 20, this.rng() * Math.PI * 2);
    }
  }
  // squeeze everyone into a small clump
  gather(cx = this.ww / 2, cy = this.wh / 2, radius = 28) {
    for (let i = 0; i < this.n; i++) {
      const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * radius;
      this._spawn(i, cx + Math.cos(a) * r, cy + Math.sin(a) * r, this.rng() * Math.PI * 2);
    }
  }

  step(dt) {
    dt = Math.min(dt, 1 / 20);
    const sub = dt > 1 / 40 ? 2 : 1;
    for (let s = 0; s < sub; s++) this._step(dt / sub);
  }

  _step(dt) {
    const { x, y, vx, vy, hd, turn, wa, scare, n, p, rules: r, ww, wh } = this;
    const cell = p.vision, cols = Math.ceil(ww / cell) + 1, rows = Math.ceil(wh / cell) + 1;
    if (this.head.length < cols * rows) this.head = new Int32Array(cols * rows);
    const head = this.head, next = this.next;
    head.fill(-1, 0, cols * rows);
    for (let i = 0; i < n; i++) {           // put every fish in a grid cell so we only look at near neighbours
      const c = Math.min(cols - 1, Math.max(0, (x[i] / cell) | 0)) + Math.min(rows - 1, Math.max(0, (y[i] / cell) | 0)) * cols;
      next[i] = head[c]; head[c] = i;
    }
    const vis2 = p.vision * p.vision, sep2 = p.sepDist * p.sepDist;
    const anyRule = r.sep > 0 || r.ali > 0 || r.coh > 0;

    for (let i = 0; i < n; i++) {
      const xi = x[i], yi = y[i];
      let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, cnt = 0;
      const gx = Math.min(cols - 1, Math.max(0, (xi / cell) | 0)), gy = Math.min(rows - 1, Math.max(0, (yi / cell) | 0));
      for (let oy = -1; oy <= 1; oy++) {
        const yy = gy + oy; if (yy < 0 || yy >= rows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = gx + ox; if (xx < 0 || xx >= cols) continue;
          for (let j = head[xx + yy * cols]; j !== -1; j = next[j]) {
            if (j === i) continue;
            const dx = x[j] - xi, dy = y[j] - yi, d2 = dx * dx + dy * dy;
            if (d2 > vis2) continue;
            cnt++; ax += vx[j]; ay += vy[j]; cx += x[j]; cy += y[j];
            if (d2 < sep2) {                       // RULE 1: push away from anyone too close
              const d = Math.sqrt(d2) || 0.001, k = (1 - d / p.sepDist) / d;
              sx -= dx * k; sy -= dy * k;
            }
          }
        }
      }

      const speed = Math.hypot(vx[i], vy[i]) || 0.001, h = Math.atan2(vy[i], vx[i]);
      // own little wander so fish never look robotic (gets weaker when there are friends nearby)
      wa[i] += (this.rng() - 0.5) * 7 * dt - wa[i] * 0.9 * dt;
      const wk = (cnt > 0 && anyRule ? 0.3 : 1.1) * p.wander, da = h + wa[i];
      let acx = (Math.cos(da) * p.cruise - vx[i]) * wk;
      let acy = (Math.sin(da) * p.cruise - vy[i]) * wk;

      if (cnt > 0) {
        if (r.sep) { acx += sx * r.sep * 190; acy += sy * r.sep * 190; }
        if (r.ali) { acx += (ax / cnt - vx[i]) * r.ali * 3.4; acy += (ay / cnt - vy[i]) * r.ali * 3.4; }   // RULE 2
        if (r.coh) { acx += (cx / cnt - xi) * r.coh * 1.7; acy += (cy / cnt - yi) * r.coh * 1.7; }          // RULE 3
      }

      // soft walls
      const e = p.edge;
      if (xi < e) acx += (e - xi) * 4; else if (xi > ww - e) acx -= (xi - (ww - e)) * 4;
      if (yi < e) acy += (e - yi) * 4; else if (yi > wh - e) acy -= (yi - (wh - e)) * 4;

      // sharks: run away
      let fear = 0, fx = 0, fy = 0;
      for (const sh of this.sharks) {
        const dx = xi - sh.x, dy = yi - sh.y, d2 = dx * dx + dy * dy;
        if (d2 < sh.r * sh.r) {
          const d = Math.sqrt(d2) || 0.001, k = 1 - d / sh.r;
          fx += (dx / d) * k * k * p.fear; fy += (dy / d) * k * k * p.fear; fear = Math.max(fear, k);
        }
      }
      if (fear > 0) scare[i] = Math.max(scare[i], Math.min(1, fear * 1.6));
      scare[i] = Math.max(0, scare[i] - dt * 1.6);
      acx += fx; acy += fy;

      // limit steering force (smooth turning), a bit looser while scared
      const maxAcc = p.maxAcc * (1 + scare[i] * 3.5), am = Math.hypot(acx, acy);
      if (am > maxAcc) { acx = acx / am * maxAcc; acy = acy / am * maxAcc; }
      vx[i] += acx * dt; vy[i] += acy * dt;

      // limit speed
      const top = p.cruise * 1.25 + (p.maxSpeed - p.cruise * 1.25) * scare[i];
      let sp = Math.hypot(vx[i], vy[i]);
      if (sp > top) { vx[i] = vx[i] / sp * top; vy[i] = vy[i] / sp * top; sp = top; }
      else if (sp < p.minSpeed) { const m = p.minSpeed / (sp || 0.001); if (sp < 0.001) { vx[i] = p.minSpeed; vy[i] = 0; } else { vx[i] *= m; vy[i] *= m; } }

      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      const nh = Math.atan2(vy[i], vx[i]);
      let dh = nh - hd[i]; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
      turn[i] += (dh / dt - turn[i]) * Math.min(1, dt * 8); hd[i] = nh;
    }
  }

  // everything one fish "sees" - used to draw the little teaching diagrams
  inspect(i) {
    const { x, y, vx, vy, p } = this, out = { neighbors: [], close: [], avgVx: 0, avgVy: 0, cx: x[i], cy: y[i] };
    let ax = 0, ay = 0, cx = 0, cy = 0;
    for (let j = 0; j < this.n; j++) {
      if (j === i) continue;
      const d = Math.hypot(x[j] - x[i], y[j] - y[i]);
      if (d > p.vision) continue;
      out.neighbors.push(j); ax += vx[j]; ay += vy[j]; cx += x[j]; cy += y[j];
      if (d < p.sepDist) out.close.push(j);
    }
    const c = out.neighbors.length;
    if (c) { out.avgVx = ax / c; out.avgVy = ay / c; out.cx = cx / c; out.cy = cy / c; }
    return out;
  }
}

// numbers about the whole flock (used by the "together" meter and by the tests)
export function metrics(f) {
  const n = f.n; let sx = 0, sy = 0, sp = 0, cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { sx += f.vx[i]; sy += f.vy[i]; sp += Math.hypot(f.vx[i], f.vy[i]); cx += f.x[i]; cy += f.y[i]; }
  cx /= n; cy /= n;
  let spread = 0, nn = 0;
  for (let i = 0; i < n; i++) {
    spread += Math.hypot(f.x[i] - cx, f.y[i] - cy);
    let best = 1e9;
    for (let j = 0; j < n; j++) if (j !== i) best = Math.min(best, Math.hypot(f.x[i] - f.x[j], f.y[i] - f.y[j]));
    nn += best;
  }
  return { polarization: Math.hypot(sx, sy) / (sp || 1), spread: spread / n, nearest: nn / n, cx, cy };
}

// the same numbers, but cheap enough to compute many times a second (no nearest-neighbour search)
export function summary(f) {
  const n = f.n; let sx = 0, sy = 0, sp = 0, cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { sx += f.vx[i]; sy += f.vy[i]; sp += Math.hypot(f.vx[i], f.vy[i]); cx += f.x[i]; cy += f.y[i]; }
  cx /= n; cy /= n; let spread = 0;
  for (let i = 0; i < n; i++) spread += Math.hypot(f.x[i] - cx, f.y[i] - cy);
  return { polarization: Math.hypot(sx, sy) / (sp || 1), spread: spread / n, cx, cy };
}
