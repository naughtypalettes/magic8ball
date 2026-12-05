// One shared place for everything a person can customise on the ball.
// Each feature owns one key; read with get(), write with set(key, value), react with onChange().
const KEY = 'm8b.customization';

// Halftone screen shapes, in the order the shader numbers them.
export const HALFTONE_STYLES = ['dots', 'lines', 'squares', 'diamonds', 'crosshatch'];

// Ready-made halftone looks. 'newsprint' is the default dense dot screen.
export const HALFTONE_PRESETS = [
  { id: 'newsprint', name: 'Newsprint', style: 'dots', cellScale: 1, angle: 45, contrast: 1, ink: '#121212', paper: '#fdfdfb' },
  { id: 'pop', name: 'Pop art', style: 'dots', cellScale: 2.2, angle: 15, contrast: 1.25, ink: '#d62839', paper: '#fff3d6' },
  { id: 'riso', name: 'Riso blue', style: 'dots', cellScale: 1.4, angle: 22, contrast: 1.1, ink: '#2b4fc7', paper: '#f6f1e7' },
  { id: 'engraving', name: 'Engraving', style: 'lines', cellScale: 0.9, angle: 30, contrast: 1.15, ink: '#1d1a16', paper: '#f2ecdf' },
  { id: 'pixel', name: 'Pixel', style: 'squares', cellScale: 1.8, angle: 0, contrast: 1.3, ink: '#1f3b1f', paper: '#dfe8c8' },
  { id: 'etching', name: 'Etching', style: 'crosshatch', cellScale: 1.2, angle: 45, contrast: 1.1, ink: '#3a2a1c', paper: '#f5ecd9' },
];

export const defaults = {
  color: '#5a5a5a',          // ball body albedo (shown through the halftone, so it prints near-black)
  halftone: {
    preset: 'newsprint',     // id from HALFTONE_PRESETS, or 'custom' once a value is changed by hand
    style: 'dots',           // one of HALFTONE_STYLES
    cellScale: 1,            // multiplies the automatic dot size
    angle: 45,               // screen angle in degrees
    contrast: 1,             // 1 = as rendered; higher pushes tones to solid ink or bare paper
    ink: '#121212',
    paper: '#fdfdfb',
  },
  glow: null,                // owned by the glow feature
  stickers: [],              // owned by the stickers feature
};

const clone = (v) => JSON.parse(JSON.stringify(v));
let state = clone(defaults);
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved && typeof saved === 'object') state = { ...state, ...saved, halftone: { ...defaults.halftone, ...(saved.halftone || {}) } };
} catch {}

const listeners = new Set();

export function get() { return state; }

export function set(key, value) {
  state = { ...state, [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  listeners.forEach((fn) => fn(state, key));
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
