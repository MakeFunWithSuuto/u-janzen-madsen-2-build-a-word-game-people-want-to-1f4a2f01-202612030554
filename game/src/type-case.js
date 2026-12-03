/**
 * Type Case tile generator, refiller, and playability guarantor for TYPEWELD:
 * Deals 8-tile letter trays with weighted frequencies, vowel floors, 2x bonus slugs,
 * Brass Wild minting, and lookahead checks so every turn has legal forging paths.
 */

import { LETTER_VALUES, RULES, TILE_BAG_WEIGHTS, VOWELS } from './config.js';
import { pickWeighted } from './random.js';
import { hasEnoughMoves } from './solver.js';

const VOWEL_LIST = ['A', 'E', 'I', 'O', 'U'];
const FALLBACK_LETTERS = ['A', 'E', 'R', 'S', 'T', 'N', 'L'];

export function createCaseTile(rng, nextUid, options = {}) {
  const { forceWild = false, forceDouble = false, existingLetters = null } = options;
  if (forceWild) {
    return { id: nextUid(), letter: '*', value: 25, wild: true, double: false };
  }
  let letter = pickWeighted(TILE_BAG_WEIGHTS, rng);
  if (existingLetters) {
    for (let tries = 0; tries < 8; tries += 1) {
      const count = existingLetters.filter((l) => l === letter).length;
      if (count < 2) break;
      letter = pickWeighted(TILE_BAG_WEIGHTS, rng);
    }
  }
  const double = forceDouble || rng() < 0.14;
  return {
    id: nextUid(),
    letter,
    value: LETTER_VALUES[letter] || 15,
    wild: false,
    double,
  };
}

export function dealPlayableCase(currentSlots, usedWords, lexiconWords, rng, nextUid, bonusWilds = 0) {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const tiles = [];
    let vowelCount = 0;
    for (let i = 0; i < RULES.caseSize; i += 1) {
      const makeWild = i < bonusWilds;
      const lettersNow = tiles.filter((t) => !t.wild).map((t) => t.letter);
      const tile = createCaseTile(rng, nextUid, {
        forceWild: makeWild,
        forceDouble: i === RULES.caseSize - 1 && !makeWild && attempt === 0,
        existingLetters: lettersNow,
      });
      if (!tile.wild && VOWELS.has(tile.letter)) vowelCount += 1;
      tiles.push(tile);
    }
    // Guarantee at least 2 vowels in the Type Case for smooth playability
    while (vowelCount < 2) {
      const idx = tiles.findIndex((t) => !t.wild && !VOWELS.has(t.letter));
      if (idx === -1) break;
      const v = VOWEL_LIST[Math.floor(rng() * VOWEL_LIST.length)];
      tiles[idx] = { id: nextUid(), letter: v, value: LETTER_VALUES[v], wild: false, double: tiles[idx].double };
      vowelCount += 1;
    }
    if (hasEnoughMoves(currentSlots, tiles, usedWords, lexiconWords, 6)) {
      return tiles;
    }
  }
  // Fallback tray with a Brass Wild guaranteed playable
  const fallback = FALLBACK_LETTERS.map((l) => ({
    id: nextUid(),
    letter: l,
    value: LETTER_VALUES[l],
    wild: false,
    double: false,
  }));
  fallback.push(createCaseTile(rng, nextUid, { forceWild: true }));
  return fallback;
}

export function refillCaseAfterPrint(
  currentCaseTiles,
  usedCaseIds,
  currentSlots,
  usedWords,
  lexiconWords,
  rng,
  nextUid,
  bonusWilds = 0,
) {
  const remainingTiles = currentCaseTiles.filter((t) => !usedCaseIds.has(t.id));
  const needed = RULES.caseSize - remainingTiles.length;
  let mintedWilds = bonusWilds;
  const freshTiles = remainingTiles.slice();

  for (let i = 0; i < needed; i += 1) {
    if (mintedWilds > 0) {
      freshTiles.push(createCaseTile(rng, nextUid, { forceWild: true }));
      mintedWilds -= 1;
    } else {
      const lettersNow = freshTiles.filter((t) => !t.wild).map((t) => t.letter);
      freshTiles.push(createCaseTile(rng, nextUid, { existingLetters: lettersNow }));
    }
  }

  // If a Quench earned a Wild when all slots were somehow non-wild, upgrade the final tile
  if (mintedWilds > 0 && freshTiles.every((t) => !t.wild)) {
    freshTiles[freshTiles.length - 1] = createCaseTile(rng, nextUid, { forceWild: true });
  }

  if (hasEnoughMoves(currentSlots, freshTiles, usedWords, lexiconWords, 4)) {
    return freshTiles;
  }
  const existingWilds = Math.max(1, freshTiles.filter((t) => t.wild).length);
  return dealPlayableCase(currentSlots, usedWords, lexiconWords, rng, nextUid, Math.min(2, existingWilds));
}
