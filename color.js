// Ball colour: a row of preset swatches plus a custom picker, saved as custom `color` (hex).
import * as custom from './customization.js';
import { addSection } from './panel.js';

export const PALETTE = [
  { id: 'classic', name: 'Classic black', hex: '#5a5a5a' },
  { id: 'ruby', name: 'Ruby', hex: '#d0202a' },
  { id: 'tangerine', name: 'Tangerine', hex: '#f26a1b' },
  { id: 'lemon', name: 'Lemon', hex: '#f4cf1d' },
  { id: 'mint', name: 'Mint', hex: '#2fbf83' },
  { id: 'cobalt', name: 'Cobalt', hex: '#1f55e0' },
  { id: 'grape', name: 'Grape', hex: '#7b35d6' },
  { id: 'bubblegum', name: 'Bubblegum', hex: '#f0559a' },
  { id: 'pearl', name: 'Pearl', hex: '#e9e6df' },
];

const norm = (h) => String(h || '').toLowerCase();

const sec = addSection({ id: 'cz-color', title: 'Ball colour', order: 10 });
sec.insertAdjacentHTML('beforeend', `
  <div class="swatches" role="radiogroup" aria-label="Ball colour">
    ${PALETTE.map((c) => `
      <button type="button" class="swatch" role="radio" data-hex="${c.hex}" aria-label="${c.name}" title="${c.name}"
        style="--sw:${c.hex}"></button>`).join('')}
    <label class="swatch custom" title="Pick any colour">
      <input type="color" aria-label="Custom colour">
      <span aria-hidden="true">+</span>
    </label>
  </div>
  <p class="cz-note" aria-live="polite"></p>`);

const swatches = [...sec.querySelectorAll('.swatch[data-hex]')];
const picker = sec.querySelector('input[type=color]');
const customSw = sec.querySelector('.swatch.custom');
const note = sec.querySelector('.cz-note');

function render() {
  const hex = norm(custom.get().color || custom.defaults.color);
  const preset = PALETTE.find((c) => norm(c.hex) === hex);
  swatches.forEach((b) => {
    const on = norm(b.dataset.hex) === hex;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on || (!preset && b === swatches[0]) ? 0 : -1;
  });
  customSw.classList.toggle('on', !preset);
  customSw.style.setProperty('--sw', preset ? 'transparent' : hex);
  picker.value = hex;
  note.textContent = preset ? preset.name : `Custom ${hex.toUpperCase()}`;
}

swatches.forEach((b, i) => {
  b.addEventListener('click', () => custom.set('color', b.dataset.hex));
  b.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = swatches[(i + step + swatches.length) % swatches.length];
    n.focus();
    custom.set('color', n.dataset.hex);
  });
});
picker.addEventListener('input', () => custom.set('color', picker.value));

custom.onChange((s, key) => { if (key === 'color') render(); });
render();
