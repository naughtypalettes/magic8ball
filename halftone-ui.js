// Halftone controls for the Customize sheet: presets, screen style, dot size, angle, contrast, ink and paper.
// Reads and writes the `halftone` key of customization.js; app.js applies it to the shader live.
import * as custom from './customization.js';
import { addSection } from './panel.js';

const STYLE_LABELS = { dots: 'Dots', lines: 'Lines', squares: 'Squares', diamonds: 'Diamonds', crosshatch: 'Cross-hatch' };
const FIELDS = ['style', 'cellScale', 'angle', 'contrast', 'ink', 'paper'];

const current = () => ({ ...custom.defaults.halftone, ...(custom.get().halftone || {}) });

// The preset whose values match exactly, so hand-tuning back to a preset re-selects it.
function matchPreset(h) {
  const p = custom.HALFTONE_PRESETS.find((p) => FIELDS.every((f) => String(p[f]).toLowerCase() === String(h[f]).toLowerCase()));
  return p ? p.id : 'custom';
}

function update(patch) {
  const next = { ...current(), ...patch };
  next.preset = patch.preset || matchPreset(next);
  custom.set('halftone', next);
}

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
}

// A small swatch that previews a preset: its paper with a few dots of its ink in its screen shape.
function swatch(p) {
  const c = el('canvas', { width: 64, height: 64, 'aria-hidden': 'true', class: 'ht-swatch' });
  const g = c.getContext('2d');
  g.fillStyle = p.paper;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = p.ink;
  const step = 7 * Math.min(p.cellScale, 1.8);
  g.save();
  g.translate(32, 32);
  g.rotate((p.angle * Math.PI) / 180);
  const a = (p.angle * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let y = -60; y < 60; y += step) {
    for (let x = -60; x < 60; x += step) {
      // tone runs from dark at the bottom left to light at the top right, like a lit ball
      const sx = x * ca - y * sa, sy = x * sa + y * ca;
      const k = Math.min(1, Math.max(0.05, 0.55 + (sy - sx) / 90));
      const r = Math.sqrt(k) * step * 0.5;
      if (p.style === 'lines') { g.fillRect(x - step / 2, y - k * step * 0.5, step, k * step); continue; }
      if (p.style === 'crosshatch') { const w = (1 - Math.sqrt(1 - k)) * step; g.fillRect(x - step / 2, y - w / 2, step, w); g.fillRect(x - w / 2, y - step / 2, w, step); continue; }
      if (p.style === 'squares') { g.fillRect(x - r, y - r, 2 * r, 2 * r); continue; }
      g.beginPath();
      if (p.style === 'diamonds') { const d = r * 1.4; g.moveTo(x, y - d); g.lineTo(x + d, y); g.lineTo(x, y + d); g.lineTo(x - d, y); }
      else g.arc(x, y, r * 1.15, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
  return c;
}

function slider(id, label, min, max, step, fmt, key) {
  const out = el('output', { for: id, class: 'ht-val' });
  const input = el('input', {
    id, type: 'range', min, max, step,
    oninput: (e) => update({ [key]: Number(e.target.value) }),
  });
  const row = el('div', { class: 'ht-row' }, el('label', { for: id }, label), input, out);
  return { row, set: (v) => { input.value = v; out.textContent = fmt(v); } };
}

function colour(id, label, key) {
  const input = el('input', { id, type: 'color', oninput: (e) => update({ [key]: e.target.value }) });
  return { row: el('label', { class: 'ht-colour', for: id }, input, el('span', {}, label)), set: (v) => { input.value = v; } };
}

function build(section) {
  const presets = el('div', { class: 'ht-presets', role: 'radiogroup', 'aria-label': 'Halftone preset' });
  const presetBtns = custom.HALFTONE_PRESETS.map((p) => {
    const b = el('button', {
      type: 'button', role: 'radio', class: 'ht-preset', 'data-id': p.id,
      onclick: () => { const { id, name, ...values } = p; update({ ...values, preset: id }); },
    }, swatch(p), el('span', {}, p.name));
    presets.append(b);
    return b;
  });

  const styles = el('div', { class: 'ht-styles', role: 'radiogroup', 'aria-label': 'Screen style' });
  const styleBtns = custom.HALFTONE_STYLES.map((s) => {
    const b = el('button', { type: 'button', role: 'radio', class: 'ht-chip', 'data-style': s, onclick: () => update({ style: s }) }, STYLE_LABELS[s]);
    styles.append(b);
    return b;
  });

  const size = slider('ht-size', 'Dot size', 0.5, 3, 0.1, (v) => `${Number(v).toFixed(1)}×`, 'cellScale');
  const angle = slider('ht-angle', 'Angle', 0, 90, 1, (v) => `${v}°`, 'angle');
  const contrast = slider('ht-contrast', 'Contrast', 0.6, 1.8, 0.05, (v) => `${Math.round(v * 100)}%`, 'contrast');
  const ink = colour('ht-ink', 'Ink', 'ink');
  const paper = colour('ht-paper', 'Paper', 'paper');

  const reset = el('button', {
    type: 'button', class: 'ht-reset',
    onclick: () => update({ ...custom.defaults.halftone }),
  }, 'Reset halftone');

  section.append(
    presets,
    el('h4', {}, 'Screen'),
    styles,
    size.row, angle.row, contrast.row,
    el('div', { class: 'ht-colours' }, ink.row, paper.row),
    reset,
  );

  function sync() {
    const h = current();
    presetBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === h.preset)));
    styleBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.style === h.style)));
    size.set(h.cellScale);
    angle.set(h.angle);
    contrast.set(h.contrast);
    ink.set(h.ink);
    paper.set(h.paper);
  }
  sync();
  custom.onChange((_, key) => { if (key === 'halftone') sync(); });
}

build(addSection({ id: 'cz-halftone', title: 'Halftone', order: 40 }));
