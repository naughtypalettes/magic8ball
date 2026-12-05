import * as THREE from '../vendor/three.module.min.js';
import { STICKERS, stickerCanvas } from './art.js';
import { MIN_SIZE, MAX_SIZE, DEFAULT_SIZE } from './layer.js';

const CSS = `
.stk-sheet{position:fixed;left:0;right:0;bottom:0;z-index:5;color:var(--ink,#121212);
  background:var(--paper,#fdfdfb);border-top:2px solid var(--ink,#121212);
  padding:14px max(16px,env(safe-area-inset-left,0px)) calc(env(safe-area-inset-bottom,0px) + 14px);
  transform:translateY(105%);transition:transform .25s ease;visibility:hidden}
.stk-sheet.open{transform:none;visibility:visible}
@media (prefers-reduced-motion: reduce){.stk-sheet,#stage{transition:none}}
.stk-hint{margin:0 0 10px;font-size:14px;color:var(--soft,#6b6b6b);text-align:center;text-wrap:balance}
.stk-tray{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:none;
  -webkit-overflow-scrolling:touch}
.stk-tray::-webkit-scrollbar{display:none}
.stk-item{flex:0 0 auto;width:60px;height:60px;padding:6px;border:2px solid var(--ink,#121212);
  border-radius:16px;background:var(--paper,#fdfdfb);cursor:pointer}
.stk-item:active{transform:scale(.94)}
.stk-item:focus-visible,.stk-sheet .pill:focus-visible{outline:3px solid var(--ink,#121212);outline-offset:2px}
.stk-item img{display:block;width:100%;height:100%;pointer-events:none}
.stk-controls{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;align-items:center;
  margin:2px 0 4px;font:600 14px/1 Inter,system-ui,sans-serif}
.stk-controls[hidden]{display:grid;visibility:hidden}
.stk-controls input[type=range]{width:100%;height:32px;accent-color:var(--ink,#121212)}
.stk-row{display:flex;gap:8px;margin-top:8px}
.stk-row .pill{flex:1;padding:0 10px}
.stk-row .pill:disabled{opacity:.35;cursor:default}
body.stk-editing .bottom{visibility:hidden}
.top .stk-toggle{margin-left:auto;display:grid;place-items:center;width:44px;padding:0}
body.stk-editing .top button{visibility:hidden}
#stage{transition:transform .25s ease}
.stk-cz-note{margin:0 0 10px;color:var(--soft,#6b6b6b);font-size:14px}
body.stk-editing #stage{cursor:crosshair}
`;

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const c of children) n.append(c);
  return n;
}

/**
 * The sticker editing mode: a toggle button, a bottom sheet with the sticker tray,
 * and touch handling on the 3D canvas while the mode is on.
 *
 * While editing, pointer events on the canvas are captured here and never reach
 * the app's own tap/shake-to-answer handlers.
 *
 * @param {object} opts
 * @param {ReturnType<import('./layer.js').createStickerLayer>} opts.layer
 * @param {THREE.Mesh} opts.ball
 * @param {THREE.Camera} opts.camera
 * @param {HTMLElement} opts.domElement  The 3D canvas.
 * @param {HTMLElement} [opts.toggleParent] Where the "Stickers" button goes when there is no Customize sheet.
 * @param {Function} [opts.addSection] panel.js's addSection, when the shared Customize sheet exists.
 * @param {(editing: boolean) => void} [opts.onModeChange]
 */
export function createStickerEditor({
  layer,
  ball,
  camera,
  domElement,
  toggleParent = null,
  addSection = null,
  onModeChange = () => {},
}) {
  if (!document.getElementById('stk-css')) {
    document.head.append(el('style', { id: 'stk-css', text: CSS }));
  }

  // ---- DOM ----
  const toggle = el('button', { class: 'pill stk-toggle', type: 'button', 'aria-label': 'Stickers', title: 'Stickers' });
  toggle.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M5 4h14a1 1 0 0 1 1 1v8.5L13.5 20H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M20 13.5h-5.5a1 1 0 0 0-1 1V20"/></svg>';

  const tray = el('div', { class: 'stk-tray', role: 'list' });
  for (const s of STICKERS) {
    const img = el('img', { alt: '' });
    img.src = stickerCanvas(s.id).toDataURL();
    const b = el('button', { class: 'stk-item', type: 'button', 'aria-label': `Add ${s.label} sticker`, role: 'listitem' }, [img]);
    b.addEventListener('click', () => addFacingCamera(s.id));
    tray.append(b);
  }

  const size = el('input', { type: 'range', min: String(MIN_SIZE), max: String(MAX_SIZE), step: '0.01', 'aria-label': 'Sticker size' });
  const rot = el('input', { type: 'range', min: '-180', max: '180', step: '1', 'aria-label': 'Sticker rotation' });
  const controls = el('div', { class: 'stk-controls', hidden: '' }, [
    el('span', { text: 'Size' }), size,
    el('span', { text: 'Turn' }), rot,
  ]);
  const del = el('button', { class: 'pill', type: 'button', text: 'Remove' });
  const clear = el('button', { class: 'pill', type: 'button', text: 'Clear all' });
  const done = el('button', { class: 'pill solid', type: 'button', text: 'Done' });
  const hint = el('p', { class: 'stk-hint' });
  const sheet = el('div', { class: 'stk-sheet', role: 'dialog', 'aria-label': 'Stickers' }, [
    hint, tray, controls, el('div', { class: 'stk-row' }, [del, clear, done]),
  ]);
  // With the shared Customize sheet, stickers get a section there whose button opens the
  // tray; without it, a compact pill in the header does.
  let czSection = null;
  if (addSection) {
    czSection = addSection({ id: 'cz-stickers', title: 'Stickers', order: 20 });
    const open = el('button', { class: 'pill solid', type: 'button', text: 'Place stickers' });
    open.addEventListener('click', () => {
      document.getElementById('customize')?.close?.();
      setEditing(true);
    });
    czSection.append(
      el('p', { class: 'stk-cz-note', text: 'Decorate the ball. Stickers stay clear of the 8 and the answer window.' }),
      open
    );
  } else {
    const actions = toggleParent?.querySelector('.top-actions');
    const sound = toggleParent?.querySelector('#sound');
    if (actions) actions.prepend(toggle);
    else if (sound) sound.before(toggle);
    else (toggleParent || document.body).append(toggle);
  }
  document.body.append(sheet);

  let editing = false;

  // While the tray is open, slide the 3D stage up so the ball sits in the space above it.
  const stageEl = domElement.closest('#stage') || domElement;
  function liftStage() {
    if (!editing) {
      stageEl.style.transform = '';
      return;
    }
    const free = window.innerHeight - sheet.offsetHeight;
    const shift = Math.max(0, window.innerHeight / 2 - free / 2 - 12);
    stageEl.style.transform = `translateY(${-shift}px)`;
  }
  new ResizeObserver(() => editing && liftStage()).observe(sheet);

  function syncControls() {
    const s = layer.selected;
    controls.hidden = !s;
    del.disabled = !s;
    clear.disabled = layer.list().length === 0;
    hint.textContent = s
      ? 'Drag the sticker to move it. Pinch or use the sliders to resize and turn it.'
      : 'Tap a sticker to add it. Drag the ball to spin it and reach the other side.';
    if (s) {
      size.value = String(s.size);
      rot.value = String(-Math.round(THREE.MathUtils.radToDeg(s.rot))); // slider right = clockwise
    }
  }

  function setEditing(on) {
    if (on === editing) return;
    editing = on;
    sheet.classList.toggle('open', on);
    document.body.classList.toggle('stk-editing', on);
    liftStage();
    if (on) requestAnimationFrame(() => (tray.querySelector('button') || done).focus({ preventScroll: true }));
    else if (toggle.isConnected) toggle.focus({ preventScroll: true });
    if (on) {
      spin.yaw = ball.rotation.y;
      spin.pitch = ball.rotation.x;
    } else {
      layer.select(null);
      settle();
    }
    syncControls();
    onModeChange(on);
  }

  toggle.addEventListener('click', () => setEditing(!editing));
  done.addEventListener('click', () => setEditing(false));
  del.addEventListener('click', () => {
    const s = layer.selected;
    if (s) layer.remove(s.id);
    syncControls();
  });
  clear.addEventListener('click', () => {
    layer.clear();
    syncControls();
  });
  size.addEventListener('input', () => {
    const s = layer.selected;
    if (s) layer.update(s.id, { size: Number(size.value) }, { silent: true });
  });
  rot.addEventListener('input', () => {
    const s = layer.selected;
    if (s) layer.update(s.id, { rot: -THREE.MathUtils.degToRad(Number(rot.value)) }, { silent: true });
  });
  // Save once the slider is released rather than on every frame of the drag.
  for (const input of [size, rot]) {
    input.addEventListener('change', () => {
      const s = layer.selected;
      if (s) layer.update(s.id, {});
    });
  }

  // Candidate spots spread evenly over the sphere (a Fibonacci lattice).
  const CANDIDATES = Array.from({ length: 400 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 400;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });

  /**
   * Put a new sticker where you can see it: on the side facing you, clear of the 8 and
   * the window, and as far as possible from the stickers already there.
   */
  function addFacingCamera(type) {
    ball.updateMatrixWorld(true);
    const view = ball.worldToLocal(camera.getWorldPosition(new THREE.Vector3())).normalize();
    const existing = layer.list().map((s) => new THREE.Vector3().fromArray(s.dir));
    const size = DEFAULT_SIZE;
    let best = null;
    let bestScore = -Infinity;
    for (const c of CANDIDATES) {
      const facing = c.dot(view);
      if (facing < 0.35) continue;
      const fitted = new THREE.Vector3().fromArray(layer.fit(c.toArray(), size));
      if (fitted.angleTo(c) > 1e-3) continue; // inside a keep-out zone
      const gap = existing.length ? Math.min(...existing.map((d) => d.angleTo(c))) : Math.PI;
      const score = Math.min(gap, size * 1.1) * 2 + facing;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    const dir = best ? best.toArray() : layer.fit(view.toArray(), size);
    layer.add(type, dir, { size, rot: THREE.MathUtils.degToRad((Math.random() - 0.5) * 30) });
    syncControls();
  }

  // ---- Touch / mouse on the canvas ----
  const pointers = new Map(); // pointerId -> {x,y}
  let gesture = null;

  function onDown(e) {
    if (!editing || e.target !== domElement) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    domElement.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const s = layer.selected;
      const [a, b] = [...pointers.values()];
      gesture = s
        ? { kind: 'pinch', id: s.id, startSize: s.size, startRot: s.rot,
            startDist: Math.hypot(b.x - a.x, b.y - a.y), startAngle: Math.atan2(b.y - a.y, b.x - a.x) }
        : null;
      return;
    }
    if (pointers.size > 2) return;

    const hit = layer.pick(e.clientX, e.clientY);
    if (hit.kind === 'sticker') {
      layer.select(hit.id);
      // Keep the point you grabbed under your finger instead of snapping the center to it.
      gesture = {
        kind: 'move', id: hit.id, moved: false,
        grab: new THREE.Vector3().fromArray(hit.dir),
        start: new THREE.Vector3().fromArray(layer.selected.dir),
      };
    } else {
      gesture = { kind: 'spin', x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
    }
    syncControls();
  }

  // Spinning the ball while editing. The app owns ball.rotation.y for its flip to the
  // answer window; while editing it holds still (see onModeChange), and on Done we ease
  // the ball back to the nearest resting side.
  const spin = { yaw: 0, pitch: 0, raf: 0 };
  function settle() {
    const from = { yaw: ball.rotation.y, pitch: ball.rotation.x };
    const twoPi = Math.PI * 2;
    let yaw = ((from.yaw % twoPi) + twoPi) % twoPi;
    from.yaw = yaw;
    // Rest on the 8 side unless the window side is closer.
    const to = Math.abs(yaw - Math.PI) < Math.PI / 2 ? Math.PI : yaw > Math.PI ? twoPi : 0;
    const t0 = performance.now();
    cancelAnimationFrame(spin.raf);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 450);
      const e = 1 - (1 - k) ** 3;
      ball.rotation.y = from.yaw + (to - from.yaw) * e;
      ball.rotation.x = from.pitch * (1 - e);
      if (k < 1) spin.raf = requestAnimationFrame(step);
      else ball.rotation.y = to % twoPi;
    };
    spin.raf = requestAnimationFrame(step);
  }

  function onMove(e) {
    if (!editing || !pointers.has(e.pointerId)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;

    if (gesture.kind === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      layer.update(gesture.id, {
        size: gesture.startSize * (dist / Math.max(gesture.startDist, 1)),
        rot: gesture.startRot - (angle - gesture.startAngle),
      }, { silent: true });
      gesture.changed = true;
      syncControls();
    } else if (gesture.kind === 'move') {
      const hit = layer.pick(e.clientX, e.clientY);
      if (hit.kind !== 'none') {
        const q = new THREE.Quaternion().setFromUnitVectors(gesture.grab, new THREE.Vector3().fromArray(hit.dir));
        layer.update(gesture.id, { dir: gesture.start.clone().applyQuaternion(q).toArray() }, { silent: true });
        gesture.moved = true;
      }
    } else if (gesture.kind === 'spin') {
      const dx = e.clientX - gesture.x;
      const dy = e.clientY - gesture.y;
      gesture.x = e.clientX;
      gesture.y = e.clientY;
      cancelAnimationFrame(spin.raf);
      ball.rotation.y += dx * 0.01;
      ball.rotation.x = THREE.MathUtils.clamp(ball.rotation.x + dy * 0.008, -1.1, 1.1);
    }
  }

  function onUp(e) {
    if (!pointers.has(e.pointerId)) return;
    if (editing) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    pointers.delete(e.pointerId);
    if (!gesture) return;
    if (gesture.kind === 'spin' && pointers.size === 0) {
      const tap = Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) < 8;
      if (tap) layer.select(null);
      syncControls();
    }
    if ((gesture.kind === 'move' && gesture.moved) || (gesture.kind === 'pinch' && gesture.changed)) {
      layer.update(gesture.id, {}); // commit + save
    }
    if (pointers.size === 0) gesture = null;
    else if (gesture.kind === 'pinch') gesture = null; // one finger left after a pinch: stop
  }

  // Capture phase on window, so the app's own canvas listeners never see edit-mode touches.
  const swallow = (e) => {
    if (editing && e.target === domElement) {
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
    }
  };
  const opts = { capture: true, passive: false };
  window.addEventListener('pointerdown', onDown, opts);
  window.addEventListener('pointermove', onMove, opts);
  window.addEventListener('pointerup', onUp, opts);
  window.addEventListener('pointercancel', onUp, opts);
  for (const t of ['click', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'dblclick']) {
    window.addEventListener(t, swallow, opts);
  }

  syncControls();

  return {
    get editing() {
      return editing;
    },
    setEditing,
    dispose() {
      toggle.remove();
      czSection?.remove();
      sheet.remove();
      window.removeEventListener('pointerdown', onDown, opts);
      window.removeEventListener('pointermove', onMove, opts);
      window.removeEventListener('pointerup', onUp, opts);
      window.removeEventListener('pointercancel', onUp, opts);
      for (const t of ['click', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'dblclick']) {
        window.removeEventListener(t, swallow, opts);
      }
    },
  };
}
