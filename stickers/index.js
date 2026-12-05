// Stickers: decorate the ball with original sticker art, saved in the shared
// customization settings under `stickers`.
import { camera, ball, custom, state, CAP, WIN } from '../app.js';
import { createStickerLayer } from './layer.js';
import { createStickerEditor } from './editor.js';

const layer = createStickerLayer({
  ball,
  radius: 1,
  // The white 8 disc faces +Z and the answer window faces -Z: keep both clear.
  keepOut: [
    { dir: [0, 0, 1], angle: CAP },
    { dir: [0, 0, -1], angle: WIN + 0.035 }, // plus the window's ring
  ],
  camera,
  domElement: document.getElementById('gl'),
  onChange: (list) => custom.set('stickers', list),
});
layer.load(custom.get().stickers);

// The shared Customize sheet (panel.js) may not exist yet; fall back to a header button.
const panel = await import('../panel.js').catch(() => null);

createStickerEditor({
  addSection: panel?.addSection ?? null,
  layer,
  ball,
  camera,
  domElement: document.getElementById('gl'),
  toggleParent: document.querySelector('.top'),
  onModeChange: (editing) => {
    state.hold = editing;
  },
});
