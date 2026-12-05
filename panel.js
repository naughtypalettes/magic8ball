// The shared "Customize" sheet. Every feature adds its own section:
//   import { addSection } from './panel.js';
//   const el = addSection({ id: 'cz-glow', title: 'Glow', order: 30 });
// Sections are sorted by `order` (color 10, stickers 20, glow 30, halftone 40 are suggestions).
let dialog = null;

export function sheet() {
  if (dialog) return dialog;
  dialog = document.getElementById('customize');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'customize';
    dialog.className = 'sheet';
    dialog.setAttribute('aria-labelledby', 'customize-title');
    dialog.innerHTML = `
      <div class="sheet-head">
        <h2 id="customize-title">Customize</h2>
        <button class="pill" type="button" data-close>Done</button>
      </div>
      <div class="cz-body cz-sections"></div>`;
    document.body.append(dialog);
  }
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
  // tap on the backdrop closes it
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  let btn = document.getElementById('customize-open');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'customize-open';
    btn.type = 'button';
    btn.className = 'pill icon';
    btn.setAttribute('aria-label', 'Customize');
    btn.title = 'Customize';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.8-.5-1.2-.3-.3-.4-.6-.4-1 0-.9.8-1.6 1.7-1.6h2A4.4 4.4 0 0 0 21 11.1C21 6.6 17 3 12 3Zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z"/></svg>';
    const top = document.querySelector('.top');
    const actions = top.querySelector('.top-actions') || (() => {
      const a = document.createElement('div');
      a.className = 'top-actions';
      [...top.querySelectorAll(':scope > button')].forEach((b) => a.append(b));
      top.append(a);
      return a;
    })();
    actions.prepend(btn);
  }
  btn.addEventListener('click', () => { document.body.classList.add('customizing'); dialog.showModal(); });
  // the ball lifts above the sheet while it is open (style.css), so every change previews live
  dialog.addEventListener('close', () => document.body.classList.remove('customizing'));
  return dialog;
}

export function addSection({ id, title, order = 50 }) {
  const body = sheet().querySelector('.cz-body');
  let sec = document.getElementById(id);
  if (sec) return sec;
  sec = document.createElement('section');
  sec.className = 'cz-section';
  sec.id = id;
  sec.dataset.order = order;
  sec.setAttribute('aria-labelledby', `${id}-title`);
  sec.innerHTML = `<h3 id="${id}-title">${title}</h3>`;
  const after = [...body.children].find((s) => Number(s.dataset.order) > order);
  body.insertBefore(sec, after || null);
  return sec;
}
