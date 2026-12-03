/**
 * Twelve named Press Orders (contracts) pinned above the press bed.
 * Completing any active order stamps it APPROVED, pays bonus points,
 * and grants either a fresh Ink Token or an extra Press Turn on major orders.
 */

import { BRASS_LETTERS, RULES, VOWELS } from './config.js';
import { shuffleCopy } from './random.js';

function hasTwinLetters(word) {
  for (let i = 1; i < word.length; i += 1) {
    if (word[i] === word[i - 1]) return true;
  }
  return false;
}

function countVowels(word) {
  let count = 0;
  for (let i = 0; i < word.length; i += 1) {
    if (VOWELS.has(word[i])) count += 1;
  }
  return count;
}

function hasBrassLetter(word) {
  for (let i = 0; i < word.length; i += 1) {
    if (BRASS_LETTERS.has(word[i])) return true;
  }
  return false;
}

export const ORDER_CATALOG = [
  {
    id: 'anagram-shift',
    title: 'Anagram Shift',
    requirement: 'Trigger a RECAST mutation',
    rewardPoints: 220,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => analysis.mutation.id === 'RECAST',
  },
  {
    id: 'longform-edition',
    title: 'Longform Press',
    requirement: 'Print a 7+ letter word',
    rewardPoints: 280,
    rewardPerk: '+1 Turn',
    perkType: 'turn',
    check: (analysis) => analysis.word.length >= 7,
  },
  {
    id: 'heat-keeper',
    title: 'Heat Keeper',
    requirement: 'Carry 3+ Warm/Hot letters',
    rewardPoints: 210,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => analysis.inheritedSlots.filter((s) => s.heat >= 2).length >= 3,
  },
  {
    id: 'quench-burst',
    title: 'Quench Forge',
    requirement: 'Quench a Hot (H3/H4) letter',
    rewardPoints: 200,
    rewardPerk: '+1 Wild',
    perkType: 'wild',
    check: (analysis) => analysis.quenchedSlots.length >= 1,
  },
  {
    id: 'brass-accent',
    title: 'Brass Accent',
    requirement: 'Use J, K, Q, V, W, X, Y, or Z',
    rewardPoints: 230,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => hasBrassLetter(analysis.word),
  },
  {
    id: 'twin-letters',
    title: 'Twin Slugs',
    requirement: 'Print double letters (PRESS, GLASS)',
    rewardPoints: 220,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => hasTwinLetters(analysis.word),
  },
  {
    id: 'vowel-choir',
    title: 'Vowel Choir',
    requirement: 'Print a word with 3+ vowels',
    rewardPoints: 180,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => countVowels(analysis.word) >= 3,
  },
  {
    id: 'bold-weld',
    title: 'Heavy Weld',
    requirement: 'Spend 3+ Type Case tiles',
    rewardPoints: 260,
    rewardPerk: '+1 Turn',
    perkType: 'turn',
    check: (analysis) => analysis.caseCount >= 3,
  },
  {
    id: 'step-up',
    title: 'Double Extend',
    requirement: 'Grow word by +2 letters',
    rewardPoints: 250,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => analysis.lengthDelta >= 2,
  },
  {
    id: 'mirror-ends',
    title: 'Bookend Seal',
    requirement: 'Same first & last letter',
    rewardPoints: 240,
    rewardPerk: '+1 Wild',
    perkType: 'wild',
    check: (analysis) => analysis.word.length >= 4 && analysis.word[0] === analysis.word[analysis.word.length - 1],
  },
  {
    id: 'chain-climber',
    title: 'White-Hot Chain',
    requirement: 'Reach 2.2x+ Heat multiplier',
    rewardPoints: 270,
    rewardPerk: '+1 Turn',
    perkType: 'turn',
    check: (_analysis, scoreInfo) => scoreInfo.heatMultiplier >= 2.2,
  },
  {
    id: 'clean-trim',
    title: 'Crisp Trim',
    requirement: 'Shorten word while spending type',
    rewardPoints: 190,
    rewardPerk: '+1 Ink',
    perkType: 'ink',
    check: (analysis) => analysis.mutation.id === 'TRIM',
  },
];

export function createOrderDeck(rng) {
  const ordered = shuffleCopy(ORDER_CATALOG, rng);
  // Ensure the first 3 visible orders always showcase diverse, immediately achievable goals.
  const starterIds = ['anagram-shift', 'longform-edition', 'brass-accent'];
  const head = starterIds.map((id) => ORDER_CATALOG.find((o) => o.id === id));
  const tail = ordered.filter((o) => !starterIds.includes(o.id));
  return [...head, ...tail];
}

export function evaluateActiveOrders(activeOrders, analysis, heatMultiplier) {
  if (
    analysis.word.length < RULES.minWordLength ||
    analysis.inheritedCount < RULES.minInherited ||
    analysis.caseCount < RULES.minCaseUsed
  ) {
    return [];
  }
  const scoreProbe = { heatMultiplier };
  return activeOrders.filter((order) => order.check(analysis, scoreProbe));
}
