// Glow controls, mounted as one section of the shared Customize sheet (<dialog id="customize">).
import { STYLES, SWATCHES, readGlow, setGlow } from './glow.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./glow.css', import.meta.url).href;
document.head.append(css);

const LABEL = { off: 'Off', halo: 'Halo', rim: 'Rim', neon: 'Neon' };
const NAME = {
  '#ff2e88': 'Hot pink', '#ff5a1f': 'Tangerine', '#ffc400': 'Gold',
  '#2bd96b': 'Lime', '#00b8ff': 'Sky', '#7a4dff': 'Violet',
};

// The Customize sheet is shared with the other features (panel.js). Until that file is on the
// page, use a plain stand-in with the same addSection() shape.
function fallbackAddSection({ id, title }) {
  let dlg = document.getElementById('customize');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'customize';
    dlg.className = 'cz';
    dlg.setAttribute('aria-label', 'Customize your ball');
    dlg.innerHTML = `
      <div class="cz-head"><h2>Customize</h2><button type="button" class="pill" data-close>Done</button></div>
      <div class="cz-body"></div>`;
    document.body.append(dlg);
    dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    const open = document.createElement('button');
    open.type = 'button';
    open.id = 'customize-open';
    open.className = 'pill';
    open.textContent = 'Customize';
    open.addEventListener('click', () => dlg.showModal());
    const actions = document.createElement('div');
    actions.className = 'top-actions cz-fallback-actions';
    document.querySelector('.top').append(actions);
    actions.append(open, document.getElementById('sound'));
  }
  const sec = document.createElement('section');
  sec.className = 'cz-section';
  sec.id = id;
  sec.setAttribute('aria-labelledby', `${id}-title`);
  sec.innerHTML = `<h3 id="${id}-title">${title}</h3>`;
  (dlg.querySelector('.cz-body') || dlg).append(sec);
  return sec;
}

let addSection = fallbackAddSection;
try { ({ addSection } = await import('./panel.js')); } catch {}

const sec = addSection({ id: 'cz-glow', title: 'Glow', order: 30 });
sec.insertAdjacentHTML('beforeend', `  <div class="gl-seg" role="radiogroup" aria-label="Glow style">
    ${STYLES.map((s) => `<label><input type="radio" name="gl-style" value="${s}"><span>${LABEL[s]}</span></label>`).join('')}
  </div>
  <fieldset class="gl-more">
    <legend class="sr">Glow settings</legend>
    <div class="gl-row" role="radiogroup" aria-label="Glow colour">
      ${SWATCHES.map((c) => `<label class="gl-swatch" style="--c:${c}"><input type="radio" name="gl-color" value="${c}" aria-label="${NAME[c]}"></label>`).join('')}
      <label class="gl-swatch gl-custom" title="Any colour"><input type="color" name="gl-pick" aria-label="Pick any colour"></label>
    </div>
    <label class="gl-slider"><span>Brightness</span><input type="range" name="gl-intensity" min="0" max="1" step="0.01"></label>
    <label class="gl-slider"><span>Spread</span><input type="range" name="gl-size" min="0" max="1" step="0.01"></label>
    <div class="gl-row gl-split">
      <div class="gl-seg gl-seg-sm" role="radiogroup" aria-label="Glow finish">
        <label><input type="radio" name="gl-finish" value="dots"><span>Dots</span></label>
        <label><input type="radio" name="gl-finish" value="smooth"><span>Smooth</span></label>
      </div>
      <label class="gl-switch"><input type="checkbox" name="gl-pulse" role="switch"><span>Pulse</span></label>
    </div>
  </fieldset>`);
const q = (sel) => sec.querySelector(sel);
const more = q('.gl-more');

function render() {
  const g = readGlow();
  sec.querySelectorAll('[name=gl-style]').forEach((i) => { i.checked = i.value === g.style; });
  more.disabled = g.style === 'off';
  let preset = false;
  sec.querySelectorAll('[name=gl-color]').forEach((i) => {
    i.checked = i.value.toLowerCase() === g.color.toLowerCase();
    preset ||= i.checked;
  });
  const pick = q('[name=gl-pick]');
  pick.value = g.color;
  pick.parentElement.classList.toggle('is-on', !preset);
  pick.parentElement.style.setProperty('--c', preset ? 'transparent' : g.color);
  q('[name=gl-intensity]').value = g.intensity;
  q('[name=gl-size]').value = g.size;
  sec.querySelectorAll('[name=gl-finish]').forEach((i) => { i.checked = i.value === g.finish; });
  q('[name=gl-pulse]').checked = g.pulse;
}

sec.addEventListener('input', (e) => {
  const t = e.target;
  switch (t.name) {
    case 'gl-style': setGlow({ style: t.value }); break;
    case 'gl-color':
    case 'gl-pick': setGlow({ color: t.value }); break;
    case 'gl-intensity': setGlow({ intensity: +t.value }); break;
    case 'gl-size': setGlow({ size: +t.value }); break;
    case 'gl-finish': setGlow({ finish: t.value }); break;
    case 'gl-pulse': setGlow({ pulse: t.checked }); break;
    default: return;
  }
  render();
});
// Taps on the sheet shouldn't ask the ball a question.
sec.addEventListener('pointerdown', (e) => e.stopPropagation());

render();
