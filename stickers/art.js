// Original sticker art, drawn at runtime on a canvas, so the app ships no image files.
// Each sticker gets a white "die-cut" border so it reads as a sticker on any ball color.

const SIZE = 256;

function path(ctx, fn) {
  ctx.beginPath();
  fn(ctx);
  ctx.closePath();
}

function starPath(ctx, cx, cy, outer, inner, points = 5) {
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
}

function heartPath(ctx) {
  ctx.moveTo(128, 210);
  ctx.bezierCurveTo(40, 150, 30, 95, 62, 68);
  ctx.bezierCurveTo(92, 44, 122, 58, 128, 88);
  ctx.bezierCurveTo(134, 58, 164, 44, 194, 68);
  ctx.bezierCurveTo(226, 95, 216, 150, 128, 210);
}

function boltPath(ctx) {
  ctx.moveTo(150, 28);
  ctx.lineTo(70, 140);
  ctx.lineTo(122, 140);
  ctx.lineTo(100, 228);
  ctx.lineTo(188, 108);
  ctx.lineTo(136, 108);
  ctx.lineTo(160, 28);
}

function flamePath(ctx) {
  ctx.moveTo(128, 228);
  ctx.bezierCurveTo(70, 228, 52, 180, 66, 140);
  ctx.bezierCurveTo(78, 108, 96, 104, 98, 76);
  ctx.bezierCurveTo(118, 92, 120, 110, 118, 124);
  ctx.bezierCurveTo(140, 100, 136, 58, 120, 28);
  ctx.bezierCurveTo(176, 52, 206, 110, 196, 160);
  ctx.bezierCurveTo(190, 204, 162, 228, 128, 228);
}

function moonPath(ctx) {
  ctx.arc(128, 128, 92, Math.PI * 0.35, Math.PI * 1.65, false);
  ctx.bezierCurveTo(130, 60, 112, 150, 156, 200);
}

function sparklePath(ctx) {
  const c = 128;
  ctx.moveTo(c, 24);
  ctx.quadraticCurveTo(c + 14, c - 14, 232, c);
  ctx.quadraticCurveTo(c + 14, c + 14, c, 232);
  ctx.quadraticCurveTo(c - 14, c + 14, 24, c);
  ctx.quadraticCurveTo(c - 14, c - 14, c, 24);
}

function cloudPath(ctx) {
  ctx.moveTo(60, 180);
  ctx.bezierCurveTo(20, 180, 20, 124, 62, 122);
  ctx.bezierCurveTo(60, 80, 112, 64, 134, 96);
  ctx.bezierCurveTo(150, 66, 206, 74, 200, 120);
  ctx.bezierCurveTo(240, 120, 240, 180, 196, 180);
}

function eyePath(ctx) {
  ctx.moveTo(24, 128);
  ctx.quadraticCurveTo(128, 30, 232, 128);
  ctx.quadraticCurveTo(128, 226, 24, 128);
}

function badgePath(ctx) {
  const r = 40;
  ctx.moveTo(40 + r, 70);
  ctx.arcTo(216, 70, 216, 186, r);
  ctx.arcTo(216, 186, 40, 186, r);
  ctx.arcTo(40, 186, 40, 70, r);
  ctx.arcTo(40, 70, 216, 70, r);
}

function dieCut(ctx, shape, fill, { border = 22, outline = '#111' } = {}) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path(ctx, shape);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 6;
  ctx.lineWidth = border;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.fill();
  path(ctx, shape);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = outline;
  ctx.stroke();
}

export const STICKERS = [
  {
    id: 'star',
    label: 'Star',
    draw(ctx) {
      dieCut(ctx, (c) => starPath(c, 128, 136, 104, 46), '#ffd23f');
    },
  },
  {
    id: 'heart',
    label: 'Heart',
    draw(ctx) {
      dieCut(ctx, heartPath, '#ff4d6d');
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.ellipse(84, 96, 14, 9, -0.6, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'bolt',
    label: 'Bolt',
    draw(ctx) {
      dieCut(ctx, boltPath, '#3ddcff');
    },
  },
  {
    id: 'flame',
    label: 'Flame',
    draw(ctx) {
      dieCut(ctx, flamePath, '#ff7a1a');
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(128, 214);
      ctx.bezierCurveTo(96, 214, 92, 180, 108, 160);
      ctx.bezierCurveTo(118, 176, 128, 170, 132, 150);
      ctx.bezierCurveTo(160, 170, 164, 214, 128, 214);
      ctx.fill();
    },
  },
  {
    id: 'moon',
    label: 'Moon',
    draw(ctx) {
      dieCut(ctx, moonPath, '#c6b8ff');
      ctx.fillStyle = '#111';
      starPath(ctx, 190, 70, 18, 7, 4);
      ctx.fill();
    },
  },
  {
    id: 'sparkle',
    label: 'Sparkle',
    draw(ctx) {
      dieCut(ctx, sparklePath, '#b6ff5c');
    },
  },
  {
    id: 'smile',
    label: 'Smile',
    draw(ctx) {
      dieCut(ctx, (c) => c.arc(128, 128, 100, 0, Math.PI * 2), '#ffe14d');
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.ellipse(94, 106, 12, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(162, 106, 12, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(128, 136, 52, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    },
  },
  {
    id: 'cloud',
    label: 'Cloud',
    draw(ctx) {
      dieCut(ctx, cloudPath, '#9fd8ff');
    },
  },
  {
    id: 'eye',
    label: 'Eye',
    draw(ctx) {
      dieCut(ctx, eyePath, '#f4f0ff');
      ctx.fillStyle = '#7a3cff';
      ctx.beginPath();
      ctx.arc(128, 128, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(128, 128, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(138, 116, 8, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'yes',
    label: 'Yes',
    draw(ctx) {
      dieCut(ctx, badgePath, '#2bd67b');
      ctx.fillStyle = '#111';
      ctx.font = '900 72px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('YES', 128, 132);
    },
  },
  {
    id: 'nope',
    label: 'Nope',
    draw(ctx) {
      dieCut(ctx, badgePath, '#ff5a5a');
      ctx.fillStyle = '#111';
      ctx.font = '900 64px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NOPE', 128, 132);
    },
  },
];

export const STICKER_IDS = STICKERS.map((s) => s.id);

const canvasCache = new Map();

/** Returns a 256x256 canvas with the sticker drawn on a transparent background. */
export function stickerCanvas(id) {
  if (canvasCache.has(id)) return canvasCache.get(id);
  const def = STICKERS.find((s) => s.id === id);
  if (!def) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  def.draw(ctx);
  canvasCache.set(id, canvas);
  return canvas;
}
