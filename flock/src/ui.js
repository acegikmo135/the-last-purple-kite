// ---------------------------------------------------------------------------
// ui.js - all the HTML bits on top of the sea: caption, switch, buttons, panel.
// Icons are tiny inline SVGs so nothing has to be downloaded.
// ---------------------------------------------------------------------------
const gsap = window.gsap;
const $ = id => document.getElementById(id);
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const RULE_COLOR = ['#b79cff', '#ffd166', '#5fe0cc'];       // rule 1, 2, 3 (same colours as the diagrams on the sea)

export const ICON = {
  next: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  soundOn: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>'),
  soundOff: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  squeeze: svg('<path d="M3 12h5M21 12h-5M5.5 9.5L8 12l-2.5 2.5M18.5 9.5L16 12l2.5 2.5"/>'),
  chevron: svg('<path d="M6 15l6-6 6 6"/>'),
};

export function initUI(handlers) {
  $('nextBtn').querySelector('.ico').innerHTML = ICON.next; $('gatherBtn').querySelector('.ico').innerHTML = ICON.squeeze;
  $('nextBtn').onclick = handlers.next; $('againBtn').onclick = handlers.again; $('sandBtn').onclick = handlers.sandbox;
  $('muteBtn').onclick = handlers.mute; $('startBtn').onclick = handlers.start;
}

export const ui = {
  setMuteIcon(muted) { $('muteBtn').innerHTML = muted ? ICON.soundOff : ICON.soundOn; },
  buildDots(n) { $('dots').innerHTML = '<i></i>'.repeat(n); },
  setDots(cur) { [...$('dots').children].forEach((d, i) => { d.classList.toggle('on', i === cur); d.classList.toggle('done', i < cur); }); },

  // short captions only (max ~12 words on screen at once)
  caption(text) {
    const c = $('caption'); if (c.textContent === text) return;
    c.textContent = text; $('live').textContent = text;
    gsap.fromTo(c, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out', clearProps: 'transform' });
  },
  live(text) { $('live').textContent = text; },
  bang(text, reduce) {
    const b = $('bang'); b.textContent = text; $('live').textContent = text;
    gsap.killTweensOf(b);
    gsap.timeline().fromTo(b, { opacity: 0, y: 18, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: reduce ? 0.01 : 0.7, ease: 'power3.out' }).to(b, { opacity: 0, duration: 0.8, delay: 1.2 });
  },

  showNext(on, icon = 'next') {
    const b = $('nextBtn'), was = b.style.display === 'flex';
    b.querySelector('.t').textContent = icon === 'check' ? 'Finish' : 'Next'; b.querySelector('.ico').innerHTML = ICON[icon];
    b.style.display = on ? 'flex' : 'none'; b.classList.toggle('pulse', on);
    if (on && !was) gsap.fromTo(b, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power2.out', clearProps: 'transform,opacity' });
    return on && !was;
  },
  nextVisible() { return $('nextBtn').style.display === 'flex'; },

  // the big rule switch: cfg = {n, label, on, onToggle(on)} or null to hide it
  showSwitch(cfg) {
    const s = $('switchBtn'); s.onclick = null;
    if (!cfg) { s.style.display = 'none'; return; }
    s.style.display = 'flex'; s.classList.add('glow'); s.style.setProperty('--c', RULE_COLOR[cfg.n - 1]);
    s.querySelector('.num').textContent = cfg.n; s.querySelector('.lbl').textContent = cfg.label;
    s.setAttribute('aria-label', 'Rule ' + cfg.n + ': ' + cfg.label); s.setAttribute('aria-checked', String(!!cfg.on));
    s.onclick = () => { const on = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', String(on)); s.classList.remove('glow'); cfg.onToggle(on); };
    gsap.fromTo(s, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out', clearProps: 'transform,opacity' });
  },
  showGather(on, cb) { const b = $('gatherBtn'); b.style.display = on ? 'flex' : 'none'; b.onclick = cb || null; },

  showMeter(on) { $('meter').style.display = on ? 'block' : 'none'; },
  setMeter(v) { const p = Math.round(Math.max(0, Math.min(1, v)) * 100); $('meter').querySelector('i').style.width = p + '%'; $('meterVal').textContent = p + '%'; },
  showBadge(label, value) { const b = $('badge'); b.style.display = label ? 'flex' : 'none'; $('badgeLabel').textContent = label || ''; $('badgeVal').textContent = value ?? ''; },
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
    const slider = (key, label, color, min, max, value, onInput) => {
      const l = document.createElement('label'); l.className = 'ctl'; l.style.setProperty('--c', color);
      l.innerHTML = '<span class="lab"><i></i>' + label + '</span><input type="range">';
      const input = l.querySelector('input'); input.min = min; input.max = max; input.value = value; input.setAttribute('aria-label', label); sliders[key] = input;
      const paint = () => input.style.setProperty('--p', ((input.value - min) / (max - min) * 100) + '%'); paint();
      input.addEventListener('input', () => { paint(); onInput(+input.value); }); p.appendChild(l);
      input.repaint = paint;
    };
    p.innerHTML = '<button class="head" aria-label="Show or hide controls"><span>Controls</span>' + ICON.chevron + '</button>';
    p.querySelector('.head').onclick = () => p.classList.toggle('collapsed');
    slider('sep', "Don't crash", RULE_COLOR[0], 0, 100, cfg.values.sep, v => cfg.onRule('sep', v));
    slider('ali', 'Same way', RULE_COLOR[1], 0, 100, cfg.values.ali, v => cfg.onRule('ali', v));
    slider('coh', 'Stay close', RULE_COLOR[2], 0, 100, cfg.values.coh, v => cfg.onRule('coh', v));
    slider('shark', 'Shark size', '#ff6a5c', 0, 100, cfg.values.shark, cfg.onShark);
    slider('count', 'Fish', '#ffffff', 20, cfg.maxCount, cfg.values.count, cfg.onCount);
    const chip = (text, cls, fn, aria) => { const b = document.createElement('button'); b.className = 'btn chip ' + cls; b.textContent = text; if (aria) b.setAttribute('aria-label', aria); b.onclick = fn; return b; };
    const row = () => { const d = document.createElement('div'); d.className = 'row'; p.appendChild(d); return d; };
    const sep = document.createElement('div'); sep.className = 'sep'; p.appendChild(sep);
    const presets = row(); [['ball', 'Ball'], ['cloud', 'Cloud'], ['streams', 'Streams'], ['chaos', 'Chaos']].forEach(([k, name]) => presets.appendChild(chip(name, '', () => cfg.onPreset(k))));
    const actions = row();
    actions.appendChild(chip('Colours', '', cfg.onPalette, 'Change fish colours'));
    actions.appendChild(chip('Save picture', 'light', cfg.onSave, 'Save my flock as a picture'));
    return sliders;
  },

  showEnd(on) {
    const e = $('end'); e.hidden = !on; e.classList.remove('gone');
    if (on) gsap.fromTo(e.querySelector('.content'), { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'power2.out', clearProps: 'transform' });
  },
  hideStart() { const s = $('start'); s.classList.add('gone'); setTimeout(() => { s.hidden = true; }, 650); },
  fade(on, secs = 0.3) { return gsap.to($('fade'), { opacity: on ? 1 : 0, duration: secs, ease: 'power1.inOut' }); },
};
