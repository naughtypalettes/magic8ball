// One shared place for everything a person can customise on the ball.
// Each feature owns one key; read with get(), write with set(key, value), react with onChange().
const KEY = 'm8b.customization';

export const defaults = {
  color: '#5a5a5a',          // ball body albedo (shown through the halftone, so it prints near-black)
  halftone: {
    cellScale: 1,            // multiplies the automatic dot size
    angle: 45,               // screen angle in degrees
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
