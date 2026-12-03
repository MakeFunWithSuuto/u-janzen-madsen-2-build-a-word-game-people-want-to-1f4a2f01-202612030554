/**
 * TYPEWELD configuration: letter scoring values, heat tempering tiers,
 * wordplay mutation multipliers, printer ranks, and round tuning parameters.
 */

export const GAME_TITLE = 'TYPEWELD';
export const GAME_SUBTITLE = 'Keep letters to heat them. Spend type to weld new words. Quench hot letters for bursts.';

export const RULES = {
  minWordLength: 3,
  maxWordLength: 10,
  minInherited: 2,
  minCaseUsed: 1,
  caseSize: 8,
  defaultTurns: 10,
  startingInkTokens: 2,
  maxInkTokens: 5,
  maxHeat: 4,
  quenchHeatThreshold: 3,
};

/** Letter base point values tuned for tactile risk-reward play. */
export const LETTER_VALUES = {
  A: 10, B: 25, C: 25, D: 20, E: 10, F: 30, G: 20, H: 25, I: 10,
  J: 60, K: 40, L: 15, M: 25, N: 15, O: 10, P: 25, Q: 70, R: 15,
  S: 10, T: 15, U: 15, V: 40, W: 35, X: 65, Y: 35, Z: 70,
};

/** Weighted tile bag frequencies for fair, playable Type Case deals. */
export const TILE_BAG_WEIGHTS = {
  A: 9, B: 2, C: 3, D: 4, E: 11, F: 2, G: 3, H: 3, I: 8,
  J: 1, K: 2, L: 5, M: 3, N: 6, O: 7, P: 3, Q: 1, R: 6,
  S: 7, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1,
};

export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
export const BRASS_LETTERS = new Set(['J', 'K', 'Q', 'V', 'W', 'X', 'Y', 'Z']);

/** Heat tempering tiers earned by carrying a letter across consecutive turns. */
export const HEAT_TIERS = {
  1: { name: 'Cold',   badge: 'H1', heatBonus: 0.0,  quenchPoints: 0,   color: '#94A8A4' },
  2: { name: 'Warm',   badge: 'H2', heatBonus: 0.15, quenchPoints: 0,   color: '#E6A82E' },
  3: { name: 'Hot',    badge: 'H3', heatBonus: 0.30, quenchPoints: 140, color: '#EA6B2C' },
  4: { name: 'Molten', badge: 'H4', heatBonus: 0.50, quenchPoints: 260, color: '#DC3F47' },
};

/** Five auto-detected wordplay mutations with distinct multipliers and descriptions. */
export const MUTATIONS = {
  RECAST: {
    id: 'RECAST',
    label: 'RECAST',
    tag: 'Anagram Shift',
    multiplier: 1.8,
    accent: '#E6A82E',
    detail: 'Reordered 3+ inherited letters into a fresh shape',
  },
  WELD: {
    id: 'WELD',
    label: 'WELD',
    tag: 'Heavy Forging',
    multiplier: 1.75,
    accent: '#14B89A',
    detail: 'Fused 3+ Type Case tiles onto inherited letters',
  },
  GROW: {
    id: 'GROW',
    label: 'GROW',
    tag: 'Line Extension',
    multiplier: 1.45,
    accent: '#2B8CBE',
    detail: 'Extended the press word longer with fresh type',
  },
  TRIM: {
    id: 'TRIM',
    label: 'TRIM',
    tag: 'Clean Cut',
    multiplier: 1.35,
    accent: '#9B72CF',
    detail: 'Trimmed the word shorter while forging new type',
  },
  SWAP: {
    id: 'SWAP',
    label: 'SWAP',
    tag: 'Type Swap',
    multiplier: 1.2,
    accent: '#78A89E',
    detail: 'Swapped letters in place at the same length',
  },
};

/** End-of-round Printer Rank stamps calibrated to 10-turn Proof Run scoring. */
export const PRINTER_RANKS = [
  { minScore: 8500, title: 'Grand Typographer', seal: 'S',  color: '#E6A82E' },
  { minScore: 6200, title: 'Master Printer',    seal: 'A',  color: '#14B89A' },
  { minScore: 4000, title: 'Senior Typesetter', seal: 'B',  color: '#3B9BD9' },
  { minScore: 2200, title: 'Journeyman',        seal: 'C',  color: '#B589D6' },
  { minScore: 0,    title: 'Apprentice',        seal: 'D',  color: '#8EA5A0' },
];

/** Curated starter words rich in anagrams, extensions, and common letter paths. */
export const SEED_WORDS = [
  'STONE', 'CRATE', 'SPARK', 'PLANE', 'TRACE', 'SHORE',
  'GLARE', 'STEAM', 'PRINT', 'FLAME', 'CRAFT', 'SHADE',
  'TRAIL', 'BRAVE', 'SCORE', 'SCALE', 'BLEND', 'FROST',
  'GRAIN', 'PRIME', 'SLATE', 'CHARM', 'DRIFT', 'CROWN',
];
