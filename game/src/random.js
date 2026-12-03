/**
 * Deterministic pseudo-random generator (Mulberry32) and Daily Edition seed hashing
 * so Daily puzzles and screenshot captures reproduce identical boards and tile sequences.
 */

export function hashString(text) {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function createRng(seed) {
  let state = (typeof seed === 'string' ? hashString(seed) : (seed >>> 0)) || 0x9e3779b9;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyEditionInfo(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const isoDate = `${year}-${month}-${day}`;
  const label = `Daily #${month}${day}`;
  return {
    isoDate,
    label,
    seed: hashString(`typeweld-daily-${isoDate}`),
  };
}

export function pickWeighted(weightMap, rng) {
  let total = 0;
  const entries = Object.entries(weightMap);
  for (let i = 0; i < entries.length; i += 1) total += entries[i][1];
  let roll = rng() * total;
  for (let i = 0; i < entries.length; i += 1) {
    roll -= entries[i][1];
    if (roll <= 0) return entries[i][0];
  }
  return entries[entries.length - 1][0];
}

export function shuffleCopy(items, rng) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
