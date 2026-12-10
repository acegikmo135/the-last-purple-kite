// ---------------------------------------------------------------------------
// scenes.js - the six little lessons + the end card.
// Each scene teaches ONE thing. A scene is {enter, update, exit, touch, resize, selectable}.
// Rule switches are "gated": you only get the next rule after feeling the last one.
// ---------------------------------------------------------------------------
const gsap = window.gsap;

export function makeScenes(app) {
  const { flock, r, audio, ui } = app;
  const DEF_CRUISE = 62;
  const all = (v) => ({ sep: v, ali: v, coh: v });

  // a rule switch that turns one rule on/off with a little fanfare
  function ruleSwitch(n, label, key, extra) {
    ui.showSwitch({ n, label, on: false, onToggle(on) {
      app.setRules({ [key]: on ? 1 : 0 }, 0.8);
      audio.play(on ? 'chime' : 'click');
      if (app.sel >= 0) { const p = app.toScreen(flock.x[app.sel], flock.y[app.sel]); r.sparkle(p.x, p.y, on ? 14 : 5, 30); }
      ui.live('Rule ' + n + (on ? ' on' : ' off'));
      if (extra) extra(on);
    } });
  }
  const fresh = () => { app.setOverlay(null); ui.showSwitch(null); ui.showNext(false); ui.showGather(false); ui.showMeter(false); ui.showBadge(null); ui.ringDots(0, 0); ui.showPanel(null); app.rings = null; };

  // ---------------------------------------------------------------- 1. hook
  const hook = {
    enter() {
      fresh(); gsap.killTweensOf(flock.p); flock.p.cruise = DEF_CRUISE; flock.setCount(app.defaultCount); flock.spreadOut();
      app.setRules(all(0), 0); app.setSharkScale(1); this.touches = 0; this.t = 0;
      ui.caption('Touch the water');
    },
    touch() {
      if (++this.touches === 3) { ui.caption('They run from you'); audio.play('ding'); ui.showNext(true); }
    },
    update(dt) { this.t += dt; if (this.t > 12 && !ui.nextVisible()) ui.showNext(true); },
  };

  // ---------------------------------------------------------------- 2. rule 1
  const rule1 = {
    selectable: true,
    enter() {
      fresh(); gsap.to(flock.p, { cruise: 16, duration: 0.8 }); app.setRules(all(0), 0.2);
      const squeeze = () => { flock.gather(flock.ww / 2, flock.wh / 2, 30); app.setSel(app.centerFish()); audio.play('whoosh'); r.sparkle(app.W / 2, app.H / 2, 8, 40); };
      squeeze(); app.setOverlay('sep');
      ruleSwitch(1, "Don't crash", 'sep', on => { this.on = on; if (on) this.onTime = 0; });
      ui.showGather(true, squeeze);
      this.on = false; this.onTime = 0; this.done = false;
      ui.caption('Flip the switch');
    },
    update(dt) {
      if (this.on) { this.onTime += dt; if (this.onTime > 3 && !this.done) { this.done = true; ui.caption('No more crashes'); audio.play('ding'); ui.showNext(true); } }
    },
  };

  // ---------------------------------------------------------------- 3. rule 2
  const rule2 = {
    selectable: true,
    enter() {
      fresh(); gsap.killTweensOf(flock.p); flock.p.cruise = 55; flock.spreadOut(); app.setRules({ sep: 1, ali: 0, coh: 0 }, 0.2);
      app.setSel(app.centerFish()); app.setOverlay('ali'); ui.showMeter(true);
      ruleSwitch(2, 'Same way', 'ali', on => { this.on = on; this.good = 0; if (on) this.onTime = 0; });
      this.on = false; this.good = 0; this.onTime = 0; this.done = false;
      ui.caption('Flip the switch');
    },
    update(dt) {
      if (!this.on || this.done) return;
      this.onTime += dt; this.good = app.sum.polarization > 0.6 ? this.good + dt : 0;
      if (this.good > 1.5 || this.onTime > 9) { this.done = true; ui.caption('Now they stream'); audio.play('ding'); ui.showNext(true); }
    },
  };

  // ---------------------------------------------------------------- 4. rule 3 + the big payoff
  const rule3 = {
    selectable: true,
    enter() {
      fresh(); app.setRules({ sep: 1, ali: 1, coh: 0 }, 0.4); if (!app.sum.polarization || app.sum.polarization < 0.3) { gsap.killTweensOf(flock.p); flock.p.cruise = 55; flock.spreadOut(); }
      app.setSel(app.centerFish()); app.setOverlay('coh');
      ruleSwitch(3, 'Stay close', 'coh', on => { this.on = on; this.timer = 0; });
      this.on = false; this.timer = 0; this.banged = false; this.after = 0;
      ui.caption('Flip the switch');
    },
    update(dt) {
      if (this.on && !this.banged) {
        this.timer += dt;
        if (this.timer > 1.6) {                                 // THE moment: it's a flock!
          this.banged = true; ui.bang('Flock!', app.reduce); ui.caption('And nobody is leading');
          audio.play('flourish', { vary: false }); audio.duck(2.5); app.zoomPulse();
          const c = app.toScreen(app.sum.cx, app.sum.cy); r.sparkle(c.x, c.y, 40, Math.min(app.W, app.H) * 0.25);
        }
      }
      if (this.banged) { this.after += dt; if (this.after > 2.2 && !ui.nextVisible()) ui.showNext(true); }
    },
  };

  // ---------------------------------------------------------------- 5. the shark + rings
  const shark = {
    selectable: false,
    enter() {
      fresh(); gsap.killTweensOf(flock.p); flock.p.cruise = DEF_CRUISE; app.setRules(all(1), 0.6);
      ui.showBadge('Leaders', '0'); this.t = 0; this.cleared = 0; this.holdTime = 0;
      this.layout(); ui.ringDots(0, this.rings.length); ui.caption('Herd them through the rings');
    },
    layout() {
      const spots = [[0.25, 0.3], [0.75, 0.5], [0.4, 0.78]];
      const prev = this.rings || [];
      this.rings = spots.map(([fx, fy], i) => ({ x: fx * flock.ww, y: fy * flock.wh, r: 84, done: prev[i] ? prev[i].done : false, progress: 0 }));
      this.sync();
    },
    resize() { if (this.rings) this.layout(); },
    sync() { const next = this.rings.findIndex(x => !x.done); app.rings = this.rings.filter((x, i) => x.done || i === next); },
    update(dt) {
      this.t += dt;
      const ring = this.rings.find(x => !x.done);
      if (ring) {
        let inside = 0; for (let i = 0; i < flock.n; i++) if (Math.hypot(flock.x[i] - ring.x, flock.y[i] - ring.y) < ring.r) inside++;
        ring.progress = Math.max(0, Math.min(1, ring.progress + (inside / flock.n >= 0.4 ? dt / 0.9 : -dt * 1.5)));
        if (ring.progress >= 1) {
          ring.done = true; this.cleared++; this.sync(); ui.ringDots(this.cleared, this.rings.length);
          const p = app.toScreen(ring.x, ring.y); r.sparkle(p.x, p.y, 30, ring.r * app.scale); audio.play('ding'); ui.live('Ring ' + this.cleared + ' cleared');
          if (this.cleared === this.rings.length) {
            ui.caption('Nobody led them'); audio.play('win', { vary: false }); audio.duck(3); app.zoomPulse(); ui.showNext(true);
            app.sparkleBurst(5);
          }
        }
      }
      if (this.t > 45 && !ui.nextVisible()) ui.showNext(true);
    },
  };

  // ---------------------------------------------------------------- 6. sandbox
  const PRESETS = { ball: { sep: 0.45, ali: 0.6, coh: 1.5 }, cloud: { sep: 1, ali: 0.1, coh: 0.5 }, streams: { sep: 1, ali: 1.5, coh: 0.1 }, chaos: { sep: 0.2, ali: 0, coh: 0 } };
  const toV = w => Math.round(w / 1.5 * 100), toW = v => v / 100 * 1.5;
  const sandbox = {
    selectable: false,
    enter() {
      fresh(); gsap.killTweensOf(flock.p); flock.p.cruise = DEF_CRUISE; app.setRules(all(1), 0.5); app.setSharkScale(1);
      this.sliders = ui.showPanel({
        maxCount: app.maxCount,
        values: { sep: toV(1), ali: toV(1), coh: toV(1), shark: 50, count: flock.n },
        onRule: (k, v) => { gsap.killTweensOf(flock.rules, k); flock.rules[k] = toW(v); audio.play('click', { minGap: 80 }); },
        onShark: v => { app.setSharkScale(0.5 + v / 100); },
        onCount: n => { flock.setCount(n); audio.play('click', { minGap: 80 }); },
        onPreset: key => {
          const w = PRESETS[key]; app.setRules(w, 0.7); audio.play('chime'); ui.live('Preset ' + key);
          for (const k of ['sep', 'ali', 'coh']) { this.sliders[k].value = toV(w[k]); this.sliders[k].repaint(); }
          app.sparkleBurst(2);
        },
        onPalette: () => { r.palette = (r.palette + 1) % app.palettes; audio.play('sparkle'); app.sparkleBurst(1); },
        onSave: () => app.saveImage(),
      });
      ui.showNext(true, 'check'); ui.caption('Make your own flock');
      const side = matchMedia('(min-width: 760px) and (orientation: landscape)').matches;   // side panel on the right, else a sheet at the bottom
      app.sum = Object.assign({}, app.sum); const f = flock;
      const dx = side ? f.ww * 0.36 - app.sum.cx : 0, dy = side ? 0 : f.wh * 0.3 - app.sum.cy;
      for (let i = 0; i < f.n; i++) { f.x[i] = Math.max(20, Math.min(f.ww - 20, f.x[i] + dx)); f.y[i] = Math.max(20, Math.min(f.wh - 20, f.y[i] + dy)); }
    },
    exit() { ui.showPanel(null); },
  };

  // ---------------------------------------------------------------- end card
  const end = {
    enter() {
      fresh(); app.setRules(all(1), 0.5); ui.showEnd(true); ui.caption(''); audio.play('win', { vary: false }); app.sparkleBurst(6);
    },
    exit() { ui.showEnd(false); },
  };

  return [hook, rule1, rule2, rule3, shark, sandbox, end];
}
