// Collector balls: the UI for collection.js.
// - counts answers from the 'm8b:ask' event that app.js sends
// - shows an unlock card when a new ball is earned
// - a Collection sheet to browse the series and equip a ball
// - equipping writes the ball's ink and paper into customization.js
import * as custom from './customization.js';
import * as C from './collection.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.flat().forEach((k) => k != null && n.append(k));
  return n;
};
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mixHex = (a, b, t) => {
  const A = hexRGB(a), B = hexRGB(b);
  return '#' + A.map((v, i) => Math.round((v + (B[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');
};

// ---------------------------------------------------------------------------
// Swatches: a small printed ball, drawn with the same dot logic as the shader
// ---------------------------------------------------------------------------
const swatchCache = new Map();
function swatch(ball, locked = false) {
  const key = ball.id + (locked ? ':locked' : '');
  if (swatchCache.has(key)) return swatchCache.get(key);
  const S = 240, R = S * 0.42, cx = S / 2, cy = S / 2;
  const src = document.createElement('canvas');
  src.width = src.height = S;
  const g = src.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, S, S);
  // body, lit from the upper right like the 3D studio
  const body = g.createRadialGradient(cx + R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R);
  body.addColorStop(0, '#9c9c9c');
  body.addColorStop(0.45, '#3a3a3a');
  body.addColorStop(1, '#0a0a0a');
  g.fillStyle = body;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  // glint
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath(); g.ellipse(cx + R * 0.48, cy - R * 0.5, R * 0.14, R * 0.08, -0.7, 0, Math.PI * 2); g.fill();
  // the round label
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx - R * 0.04, cy + R * 0.02, R * 0.42, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#000';
  g.font = `900 ${R * 0.62}px Archivo, "Arial Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(locked ? '?' : '8', cx - R * 0.04, cy + R * 0.06);

  // halftone it
  const { ink, paper } = ball.preset.halftone;
  const I = hexRGB(locked ? mixHex(ink, paper, 0.72) : ink);
  const Pp = hexRGB(paper);
  const img = g.getImageData(0, 0, S, S), d = img.data;
  const lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = d[i * 4] / 255;
  const out = g.createImageData(S, S), o = out.data;
  const cell = 7, ca = Math.cos(Math.PI / 4), sa = Math.sin(Math.PI / 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = ca * x - sa * y, py = sa * x + ca * y;
      const ccx = (Math.floor(px / cell) + 0.5) * cell, ccy = (Math.floor(py / cell) + 0.5) * cell;
      const sx = Math.min(S - 1, Math.max(0, Math.round(ca * ccx + sa * ccy)));
      const sy = Math.min(S - 1, Math.max(0, Math.round(-sa * ccx + ca * ccy)));
      const l = lum[sy * S + sx], L = lum[y * S + x];
      const dist = Math.hypot(px - ccx, py - ccy) / cell;
      const r = Math.sqrt(1 - l) * 0.74, aa = 0.9 / cell;
      let amt = 1 - smooth(r - aa, r + aa, dist);
      const edge = smooth(0.22, 0.42, Math.abs(L - l));
      amt += (1 - smooth(0.45, 0.55, L) - amt) * edge;
      amt += (1 - amt) * smooth(0.1, 0.03, L);
      amt *= 1 - smooth(0.86, 0.96, L);
      const k = (y * S + x) * 4;
      for (let c = 0; c < 3; c++) o[k + c] = (Pp[c] + (I[c] - Pp[c]) * amt) * 255;
      // transparent outside the ball so it sits on any tile
      o[k + 3] = 255 * Math.min(1, Math.max(0, R + 0.5 - Math.hypot(x - cx, y - cy)));
    }
  }
  g.putImageData(out, 0, 0);
  const url = src.toDataURL();
  swatchCache.set(key, url);
  return url;
}
function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Equip = merge the ball's inks into the shared halftone settings
// ---------------------------------------------------------------------------
function apply(ball) {
  const h = custom.get().halftone || {};
  custom.set('halftone', { ...h, ...ball.preset.halftone });
}
// Keep the page chrome printed in the same two inks as the ball
function syncChrome() {
  const h = { ...custom.defaults.halftone, ...(custom.get().halftone || {}) };
  const root = document.documentElement.style;
  root.setProperty('--ink', h.ink);
  root.setProperty('--paper', h.paper);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', h.paper);
}
custom.onChange((_, key) => key === 'halftone' && syncChrome());
syncChrome();

// ---------------------------------------------------------------------------
// Header button
// ---------------------------------------------------------------------------
const btnImg = el('img', { className: 'cb-mini', alt: '' });
const btnCount = el('span', { className: 'cb-count' });
const btnDot = el('span', { className: 'cb-dot', hidden: true });
const openBtn = el('button', { type: 'button', className: 'cb-open' }, btnImg, btnCount, btnDot);
const sound = document.getElementById('sound');
const actions = el('div', { className: 'cb-actions' });
sound.replaceWith(actions);
actions.append(openBtn, sound);

function refreshButton() {
  const got = C.SERIES.filter((b) => C.isUnlocked(b.id)).length;
  btnImg.src = swatch(C.getEquipped());
  btnCount.textContent = `${got}/${C.SERIES.length}`;
  const fresh = C.unseenCount();
  btnDot.hidden = !fresh;
  openBtn.setAttribute('aria-label',
    `Collection: ${got} of ${C.SERIES.length} balls${fresh ? `, ${fresh} new` : ''}`);
}

// ---------------------------------------------------------------------------
// Collection sheet
// ---------------------------------------------------------------------------
const sheetTitle = el('h2', { id: 'cb-title', textContent: 'Collector balls' });
const sheetSub = el('p', { className: 'cb-sub' });
const nextBox = el('div', { className: 'cb-next' });
const grid = el('ul', { className: 'cb-grid', role: 'list' });
const closeBtn = el('button', { type: 'button', className: 'pill', textContent: 'Done' });
const sheet = el('dialog', { className: 'cb-sheet' },
  el('header', { className: 'cb-head' }, el('div', {}, sheetTitle, sheetSub), closeBtn),
  nextBox, grid);
sheet.setAttribute('aria-labelledby', 'cb-title');
document.body.append(sheet);
closeBtn.addEventListener('click', () => sheet.close());
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener('close', () => {
  C.SERIES.forEach((b) => C.isUnlocked(b.id) && C.markSeen(b.id));
  refreshButton();
});

const bar = (value, goal) => {
  const b = el('span', { className: 'cb-bar' }, el('span', {}));
  b.firstChild.style.width = `${Math.round((value / goal) * 100)}%`;
  return b;
};
const unit = (ball, value, goal) => {
  const t = ball.rule.type;
  if (t === 'streak') return `${value} of ${goal} days in a row`;
  if (t === 'days') return `${value} of ${goal} days`;
  if (t === 'all') return `${value} of ${goal} balls`;
  if (t === 'night') return 'Not yet';
  return `${value} of ${goal}`;
};

function renderSheet() {
  const got = C.SERIES.filter((b) => C.isUnlocked(b.id)).length;
  const s = C.getStats();
  sheetSub.textContent = `${got} of ${C.SERIES.length} collected · ${s.asks} question${s.asks === 1 ? '' : 's'} asked`;
  const next = C.nextGoal();
  nextBox.replaceChildren();
  nextBox.hidden = !next;
  if (next) {
    nextBox.append(
      el('span', { className: 'cb-kicker', textContent: 'Closest unlock' }),
      el('strong', { textContent: next.ball.name }),
      el('span', { textContent: `${next.ball.blurb} ${unit(next.ball, next.value, next.goal)}.` }),
      bar(next.value, next.goal),
    );
  }
  const equipped = C.getEquipped().id;
  grid.replaceChildren(...C.SERIES.map((ball, i) => {
    const open = C.isUnlocked(ball.id);
    const isNew = open && !C.isSeen(ball.id);
    const p = C.progress(ball);
    const tile = el('button', { type: 'button', className: 'cb-tile', disabled: !open },
      el('img', { src: swatch(ball, !open), alt: '', width: 120, height: 120, loading: 'lazy' }),
      el('span', { className: 'cb-num', textContent: `No. ${String(i + 1).padStart(2, '0')}` }),
      el('strong', { textContent: open ? ball.name : 'Locked' }),
      open
        ? el('span', { className: 'cb-state', textContent: ball.id === equipped ? 'In use' : 'Tap to use' })
        : el('span', { className: 'cb-state' }, ball.blurb, ball.rule.type !== 'night' ? bar(p.value, p.goal) : null),
      isNew ? el('span', { className: 'cb-new', textContent: 'New' }) : null,
    );
    if (open) {
      tile.style.setProperty('--t-ink', ball.preset.halftone.ink);
      tile.style.setProperty('--t-paper', ball.preset.halftone.paper);
      tile.setAttribute('aria-pressed', String(ball.id === equipped));
      tile.setAttribute('aria-label', `${ball.name}. ${ball.id === equipped ? 'In use' : 'Use this ball'}`);
      tile.addEventListener('click', () => C.equip(ball.id));
    } else {
      tile.setAttribute('aria-label', `Locked ball. ${ball.blurb} ${unit(ball, p.value, p.goal)}.`);
    }
    return el('li', {}, tile);
  }));
}

openBtn.addEventListener('click', () => {
  renderSheet();
  sheet.showModal();
  closeBtn.focus();
});

// ---------------------------------------------------------------------------
// Unlock card
// ---------------------------------------------------------------------------
const uImg = el('img', { className: 'cb-u-ball', alt: '', width: 220, height: 220 });
const uName = el('h2', { id: 'cb-u-name' });
const uWhy = el('p', { className: 'cb-u-why' });
const useBtn = el('button', { type: 'button', className: 'pill solid', textContent: 'Use it' });
const laterBtn = el('button', { type: 'button', className: 'pill', textContent: 'Later' });
const unlock = el('dialog', { className: 'cb-unlock' },
  el('span', { className: 'cb-kicker', textContent: 'New ball unlocked' }),
  el('div', { className: 'cb-u-stage' }, el('span', { className: 'cb-burst' }), uImg),
  uName, uWhy,
  el('div', { className: 'cb-u-actions' }, laterBtn, useBtn));
unlock.setAttribute('aria-labelledby', 'cb-u-name');
document.body.append(unlock);

const queue = [];
let current = null;
function showNext() {
  if (unlock.open || !queue.length) return;
  current = queue.shift();
  uImg.src = swatch(current);
  uName.textContent = current.name;
  uWhy.textContent = current.blurb.replace(/\.$/, '') + ': done.';
  unlock.style.setProperty('--t-ink', current.preset.halftone.ink);
  unlock.style.setProperty('--t-paper', current.preset.halftone.paper);
  unlock.classList.remove('play');
  void unlock.offsetWidth;
  unlock.classList.add('play');
  unlock.showModal();
  useBtn.focus();
  try { navigator.vibrate && navigator.vibrate([20, 60, 40]); } catch {}
}
useBtn.addEventListener('click', () => { C.equip(current.id); unlock.close(); });
laterBtn.addEventListener('click', () => unlock.close());
unlock.addEventListener('close', () => {
  if (current) C.markSeen(current.id);
  refreshButton();
  setTimeout(showNext, 250);
});

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------
addEventListener('m8b:ask', (e) => {
  const fresh = C.recordAsk(e.detail?.via === 'shake' ? 'shake' : 'tap');
  if (fresh.length) {
    queue.push(...fresh);
    // let the answer sink in before celebrating
    setTimeout(showNext, reduceMotion ? 600 : 1400);
  }
  refreshButton();
});
C.onChange((e) => {
  if (e.type === 'equip') { apply(e.ball); refreshButton(); if (sheet.open) renderSheet(); }
});

refreshButton();
// Webfonts may land after the first swatch was drawn
document.fonts?.ready.then(() => { swatchCache.clear(); refreshButton(); });

window.ask8 = Object.assign(window.ask8 || {}, { rewards: C });
