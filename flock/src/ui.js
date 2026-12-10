// ---------------------------------------------------------------------------
// ui.js - all the HTML bits on top of the sea: caption, switch, buttons, panel.
// Icons are tiny inline SVGs so nothing has to be downloaded.
// ---------------------------------------------------------------------------
const gsap = window.gsap;
const $ = id => document.getElementById(id);
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export const ICON = {
  next: svg('<path d="M4 12h15M13 5l7 7-7 7"/>'),
  check: svg('<path d="M4 13l5 5L20 6"/>'),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  again: svg('<path d="M19 12a7 7 0 1 1-2.1-5M19 3.5v5h-5"/>'),
  soundOn: svg('<path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5q2.5 3.5 0 7M19 6q4.5 6 0 12"/>'),
  soundOff: svg('<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6"/>'),
  squeeze: svg('<path d="M3 12h6M21 12h-6M6 9l3 3-3 3M18 9l-3 3 3 3"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>'),
  save: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  palette: svg('<path d="M12 3C7 3 3 7 3 12s4 9 8 9c2 0 2-1.6 1-3s0-3 2-3h3c2 0 4-1 4-4 0-4-4-8-9-8z"/><circle cx="8" cy="11" r="1.2" fill="currentColor"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor"/><circle cx="16" cy="11" r="1.2" fill="currentColor"/>'),
  chevron: svg('<path d="M6 15l6-6 6 6"/>'),
  // rule icons
  crash: svg('<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 8V3M12 16v5M8 12H3M16 12h5"/>'),
  same: svg('<path d="M3 7h16M15 3l4 4-4 4M3 17h16M15 13l4 4-4 4"/>'),
  stay: svg('<path d="M3 5l6 6M21 5l-6 6M3 19l6-6M21 19l-6-6"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>'),
  shark: svg('<path d="M2 18h20M6 18l6-12 4 12"/>'),
  fish: svg('<path d="M2 8c3-4 7-4 10 0-3 4-7 4-10 0zM12 8l3-3v6zM9 18c3-4 7-4 10 0-3 4-7 4-10 0zM19 18l3-3v6z"/>'),
  // presets
  ball: svg('<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="14" cy="9" r="1" fill="currentColor"/><circle cx="12" cy="14" r="1" fill="currentColor"/><circle cx="15" cy="14" r="1" fill="currentColor"/>'),
  cloud: svg('<circle cx="6" cy="9" r="1" fill="currentColor"/><circle cx="16" cy="6" r="1" fill="currentColor"/><circle cx="11" cy="13" r="1" fill="currentColor"/><circle cx="19" cy="14" r="1" fill="currentColor"/><circle cx="5" cy="17" r="1" fill="currentColor"/><circle cx="14" cy="19" r="1" fill="currentColor"/>'),
  streams: svg('<path d="M3 7q5-3 9 0t9 0M3 12q5-3 9 0t9 0M3 17q5-3 9 0t9 0"/>'),
  chaos: svg('<path d="M4 18l4-10 4 8 3-12 5 14"/>'),
  meter: svg('<path d="M3 8h14M13 4l4 4-4 4M3 16h14M13 12l4 4-4 4"/>'),
};

export function initUI(handlers) {
  $('nextBtn').innerHTML = ICON.next; $('gatherBtn').innerHTML = ICON.squeeze; $('againBtn').innerHTML = ICON.again;
  $('startBtn').innerHTML = ICON.play; $('meter').querySelector('.ico').innerHTML = ICON.meter;
  $('nextBtn').onclick = handlers.next; $('againBtn').onclick = handlers.again; $('muteBtn').onclick = handlers.mute;
  $('startBtn').onclick = handlers.start;
}

export const ui = {
  setMuteIcon(muted) { $('muteBtn').innerHTML = muted ? ICON.soundOff : ICON.soundOn; $('muteBtn').style.display = 'flex'; },
  buildDots(n) { $('dots').innerHTML = '<i></i>'.repeat(n); },
  setDots(cur) { [...$('dots').children].forEach((d, i) => { d.classList.toggle('on', i === cur); d.classList.toggle('done', i < cur); }); },

  // short captions only (max ~12 words on screen at once!)
  caption(text) {
    const c = $('caption'); if (c.textContent === text) return;
    c.textContent = text; $('live').textContent = text;
    gsap.fromTo(c, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(2.4)' });
  },
  live(text) { $('live').textContent = text; },
  bang(text, reduce) {
    const b = $('bang'); b.textContent = text; $('live').textContent = text;
    gsap.killTweensOf(b);
    gsap.timeline().fromTo(b, { opacity: 0, scale: 0.3, rotation: -8 }, { opacity: 1, scale: 1, rotation: 0, duration: reduce ? 0.01 : 0.55, ease: 'back.out(3)' }).to(b, { opacity: 0, scale: 1.15, duration: 0.6, delay: 1.1 });
  },

  showNext(on, icon = 'next') {
    const b = $('nextBtn'), was = b.style.display === 'flex';
    b.innerHTML = ICON[icon]; b.setAttribute('aria-label', icon === 'check' ? 'Finish' : 'Next'); b.style.display = on ? 'flex' : 'none'; b.classList.toggle('pulse', on);
    if (on && !was) gsap.fromTo(b, { scale: 0 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', clearProps: 'transform' });
    return on && !was;
  },
  nextVisible() { return $('nextBtn').style.display === 'flex'; },

  // the big rule switch: cfg = {n, label, on, onToggle(on)} or null to hide it
  showSwitch(cfg) {
    const s = $('switchBtn'); s.onclick = null;
    if (!cfg) { s.style.display = 'none'; return; }
    s.style.display = 'flex'; s.classList.add('glow');
    s.querySelector('.num').textContent = cfg.n; s.querySelector('.lbl').textContent = cfg.label;
    s.setAttribute('aria-label', 'Rule ' + cfg.n + ': ' + cfg.label); s.setAttribute('aria-checked', String(!!cfg.on));
    s.onclick = () => { const on = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', String(on)); s.classList.remove('glow'); cfg.onToggle(on); };
    gsap.fromTo(s, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'back.out(2)', clearProps: 'transform,opacity' });
  },
  showGather(on, cb) { const b = $('gatherBtn'); b.style.display = on ? 'flex' : 'none'; b.onclick = cb || null; },

  showMeter(on) { $('meter').style.display = on ? 'flex' : 'none'; },
  setMeter(v) { $('meter').querySelector('i').style.width = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%'; },
  showBadge(text) { const b = $('badge'); b.style.display = text ? 'block' : 'none'; b.textContent = text || ''; },
  ringDots(done, total) {
    const r = $('ringDots'); if (total === 0) { r.style.display = 'none'; return; }
    r.style.display = 'flex'; r.innerHTML = '<i></i>'.repeat(total); [...r.children].forEach((d, i) => d.classList.toggle('on', i < done));
  },

  // sandbox: sliders, presets, palette, save
  showPanel(cfg) {
    const p = $('panel');
    if (!cfg) { p.style.display = 'none'; p.innerHTML = ''; return null; }
    p.style.display = 'grid'; p.classList.remove('collapsed');
    const sliders = {};
    const slider = (key, icon, label, min, max, value, onInput) => {
      const l = document.createElement('label'); l.className = 'ctl'; l.innerHTML = ICON[icon] + '<input type="range" aria-label="' + label + '">';
      const input = l.querySelector('input'); input.min = min; input.max = max; input.value = value; sliders[key] = input;
      const paint = () => input.style.setProperty('--p', ((input.value - min) / (max - min) * 100) + '%'); paint();
      input.addEventListener('input', () => { paint(); onInput(+input.value); }); p.appendChild(l);
      input.repaint = paint;
    };
    p.innerHTML = '<button class="handle" aria-label="Show or hide controls">' + ICON.chevron + '</button>';
    p.querySelector('.handle').onclick = () => p.classList.toggle('collapsed');
    slider('sep', 'crash', "Rule 1: don't crash", 0, 100, cfg.values.sep, v => cfg.onRule('sep', v));
    slider('ali', 'same', 'Rule 2: swim the same way', 0, 100, cfg.values.ali, v => cfg.onRule('ali', v));
    slider('coh', 'stay', 'Rule 3: stay together', 0, 100, cfg.values.coh, v => cfg.onRule('coh', v));
    slider('shark', 'shark', 'Shark size', 0, 100, cfg.values.shark, cfg.onShark);
    slider('count', 'fish', 'Number of fish', 20, cfg.maxCount, cfg.values.count, cfg.onCount);
    const row = (cls) => { const d = document.createElement('div'); d.className = 'row'; p.appendChild(d); return d; };
    const presets = row(); [['ball', 'Tight ball'], ['cloud', 'Lazy cloud'], ['streams', 'Streams'], ['chaos', 'Chaos']].forEach(([k, name]) => {
      const b = document.createElement('button'); b.className = 'rbtn'; b.innerHTML = ICON[k]; b.setAttribute('aria-label', name); b.onclick = () => cfg.onPreset(k); presets.appendChild(b);
    });
    const actions = row();
    const pal = document.createElement('button'); pal.className = 'rbtn action'; pal.innerHTML = ICON.palette; pal.setAttribute('aria-label', 'Change colours'); pal.onclick = cfg.onPalette; actions.appendChild(pal);
    const save = document.createElement('button'); save.className = 'rbtn save'; save.innerHTML = ICON.save; save.setAttribute('aria-label', 'Save my flock as a picture'); save.onclick = cfg.onSave; actions.appendChild(save);
    return sliders;
  },

  showEnd(on) {
    const e = $('end'); e.hidden = !on; e.classList.remove('gone');
    if (on) gsap.fromTo(e.querySelector('.card'), { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(2)' });
  },
  hideStart() { const s = $('start'); s.classList.add('gone'); setTimeout(() => { s.hidden = true; }, 650); },
  fade(on, secs = 0.3) { return gsap.to($('fade'), { opacity: on ? 1 : 0, duration: secs, ease: 'power1.inOut' }); },
};
