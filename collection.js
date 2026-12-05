// Collector ball reward system.
// Tracks usage (asks via shake/tap, days used, streaks) in localStorage and
// unlocks a series of collectible balls. Each ball is a preset for the shared
// customization structure ({ color, halftone, glow, stickers }).
// Pure logic, no DOM: rewards.js draws the UI.

const STATS_KEY = 'm8b.stats';
const COLLECTION_KEY = 'm8b.collection';

// Each ball is a "print run": the halftone pass prints in two inks, so a
// preset is the ink and paper it merges into customization.js's `halftone`.
const P = (ink, paper) => ({ halftone: { ink, paper } });
export const SERIES = [
  { id: 'classic', name: 'Classic Eight', rule: { type: 'start' }, blurb: 'Where every question starts.',
    preset: P('#121212', '#fdfdfb') },
  { id: 'cobalt', name: 'Cobalt Drop', rule: { type: 'asks', n: 5 }, blurb: 'Ask 5 questions.',
    preset: P('#1d3fbb', '#f4f1ea') },
  { id: 'ember', name: 'Ember', rule: { type: 'asks', n: 15 }, blurb: 'Ask 15 questions.',
    preset: P('#c8361b', '#fff4e8') },
  { id: 'mint', name: 'Mint Static', rule: { type: 'shakes', n: 10 }, blurb: 'Get 10 answers by shaking.',
    preset: P('#0e5c48', '#dcf7ec') },
  { id: 'knuckle', name: 'Knuckle Pink', rule: { type: 'taps', n: 25 }, blurb: 'Get 25 answers by tapping.',
    preset: P('#d6246e', '#fff0f5') },
  { id: 'owl', name: 'Night Owl', rule: { type: 'night', n: 1 }, blurb: 'Ask between midnight and 4 AM.',
    preset: P('#e8e1ff', '#17122e') },
  { id: 'sunrise', name: 'Sunrise', rule: { type: 'streak', n: 3 }, blurb: 'Ask on 3 days in a row.',
    preset: P('#b5400f', '#ffe7b8') },
  { id: 'ultraviolet', name: 'Ultraviolet', rule: { type: 'asks', n: 50 }, blurb: 'Ask 50 questions.',
    preset: P('#5a1fc4', '#f1ebff') },
  { id: 'sepia', name: 'Old Friend', rule: { type: 'days', n: 10 }, blurb: 'Ask on 10 different days.',
    preset: P('#3b2a1a', '#efe3cc') },
  { id: 'aurora', name: 'Aurora', rule: { type: 'streak', n: 7 }, blurb: 'Ask on 7 days in a row.',
    preset: P('#6dffd0', '#062a2a') },
  { id: 'gold', name: 'Gold Leaf', rule: { type: 'asks', n: 100 }, blurb: 'Ask 100 questions.',
    preset: P('#8a6200', '#fff3c4') },
  { id: 'prism', name: 'Prism', rule: { type: 'asks', n: 250 }, blurb: 'Ask 250 questions.',
    preset: P('#b0007e', '#dcf6ff') },
  { id: 'oracle', name: 'The Oracle', rule: { type: 'all' }, blurb: 'Collect every other ball.',
    preset: P('#ffd54a', '#0a0a0a') },
];

const defaultStats = () => ({ asks: 0, shakes: 0, taps: 0, night: 0, days: [], streak: 0, bestStreak: 0, lastDay: null });

function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: keep in memory */ }
}

let stats = { ...defaultStats(), ...read(STATS_KEY, {}) };
let collection = { unlocked: ['classic'], equipped: 'classic', seen: ['classic'], ...read(COLLECTION_KEY, {}) };
const listeners = new Set();

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function daysBetween(a, b) {
  const [ya, ma, da] = a.split('-').map(Number); const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

export function progress(ball, s = stats, unlocked = collection.unlocked) {
  const r = ball.rule;
  switch (r.type) {
    case 'start': return { value: 1, goal: 1 };
    case 'asks': return { value: Math.min(s.asks, r.n), goal: r.n };
    case 'shakes': return { value: Math.min(s.shakes, r.n), goal: r.n };
    case 'taps': return { value: Math.min(s.taps, r.n), goal: r.n };
    case 'night': return { value: Math.min(s.night, r.n), goal: r.n };
    case 'streak': return { value: Math.min(s.bestStreak, r.n), goal: r.n };
    case 'days': return { value: Math.min(s.days.length, r.n), goal: r.n };
    case 'all': {
      const others = SERIES.filter((b) => b.rule.type !== 'all');
      return { value: others.filter((b) => unlocked.includes(b.id)).length, goal: others.length };
    }
    default: return { value: 0, goal: 1 };
  }
}

function checkUnlocks() {
  const fresh = [];
  // Two passes so 'all' can unlock in the same ask as the last other ball.
  for (let pass = 0; pass < 2; pass++) {
    for (const ball of SERIES) {
      if (collection.unlocked.includes(ball.id)) continue;
      const p = progress(ball);
      if (p.value >= p.goal) { collection.unlocked.push(ball.id); fresh.push(ball); }
    }
  }
  return fresh;
}

/** Record one answered question. via: 'shake' | 'tap'. Returns newly unlocked balls. */
export function recordAsk(via = 'tap', now = new Date()) {
  stats.asks += 1;
  if (via === 'shake') stats.shakes += 1; else stats.taps += 1;
  if (now.getHours() < 4) stats.night += 1;
  const today = dayKey(now);
  if (stats.lastDay !== today) {
    const gap = stats.lastDay ? daysBetween(stats.lastDay, today) : null;
    stats.streak = gap === 1 ? stats.streak + 1 : 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
    if (!stats.days.includes(today)) stats.days.push(today);
    if (stats.days.length > 400) stats.days = stats.days.slice(-400);
    stats.lastDay = today;
  }
  const fresh = checkUnlocks();
  write(STATS_KEY, stats);
  write(COLLECTION_KEY, collection);
  emit({ type: 'ask', fresh });
  return fresh;
}

export function equip(id) {
  if (!collection.unlocked.includes(id)) return false;
  collection.equipped = id;
  write(COLLECTION_KEY, collection);
  emit({ type: 'equip', ball: getBall(id) });
  return true;
}

export function markSeen(id) {
  if (!collection.seen.includes(id)) { collection.seen.push(id); write(COLLECTION_KEY, collection); emit({ type: 'seen' }); }
}

export const getBall = (id) => SERIES.find((b) => b.id === id);
export const getEquipped = () => getBall(collection.equipped) || SERIES[0];
export const isUnlocked = (id) => collection.unlocked.includes(id);
export const isSeen = (id) => collection.seen.includes(id);
export const unseenCount = () => collection.unlocked.filter((id) => !collection.seen.includes(id)).length;
export const getStats = () => ({ ...stats });
export function nextGoal() {
  return SERIES.filter((b) => !isUnlocked(b.id))
    .map((b) => ({ ball: b, ...progress(b) }))
    .sort((a, b) => (b.value / b.goal) - (a.value / a.goal))[0] || null;
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(e) { listeners.forEach((fn) => { try { fn(e); } catch (err) { console.error(err); } }); }

export function resetForTests() {
  stats = defaultStats();
  collection = { unlocked: ['classic'], equipped: 'classic', seen: ['classic'] };
  write(STATS_KEY, stats); write(COLLECTION_KEY, collection);
}
