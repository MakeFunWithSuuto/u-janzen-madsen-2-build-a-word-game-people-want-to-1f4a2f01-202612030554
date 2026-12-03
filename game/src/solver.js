/**
 * Fast offline move solver for TYPEWELD:
 * - Verifies every dealt Type Case has abundant legal moves (zero unwinnable hands)
 * - Powers the optional Press Hint button when players want a nudge
 * - Drives genuine, high-scoring deterministic gameplay for screenshots
 */

import { RULES } from './config.js';
import { analyzeDraftTokens, matchWordToSources } from './morph-engine.js';
import { evaluateActiveOrders } from './press-orders.js';
import { computeHeatMultiplier, scoreMove } from './scoring.js';

function countLetters(letters) {
  const counts = new Uint8Array(26);
  for (let i = 0; i < letters.length; i += 1) {
    const code = letters[i].charCodeAt(0) - 65;
    if (code >= 0 && code < 26) counts[code] += 1;
  }
  return counts;
}

/**
 * Find up to `maxResults` valid TYPEWELD moves from the current press bed
 * and Type Case tiles, scored with active Press Orders taken into account.
 */
export function findValidMoves(currentSlots, caseTiles, usedWords, activeOrders, lexiconWords, maxResults = 40) {
  const bedCounts = new Uint8Array(26);
  for (let i = 0; i < currentSlots.length; i += 1) {
    const c = currentSlots[i].letter.charCodeAt(0) - 65;
    if (c >= 0 && c < 26) bedCounts[c] += 1;
  }

  const caseCounts = new Uint8Array(26);
  let wildCount = 0;
  for (let i = 0; i < caseTiles.length; i += 1) {
    if (caseTiles[i].wild) wildCount += 1;
    else {
      const c = caseTiles[i].letter.charCodeAt(0) - 65;
      if (c >= 0 && c < 26) caseCounts[c] += 1;
    }
  }

  const totalAvail = new Uint8Array(26);
  for (let i = 0; i < 26; i += 1) totalAvail[i] = bedCounts[i] + caseCounts[i];

  const results = [];
  const wCounts = new Uint8Array(26);

  for (let idx = 0; idx < lexiconWords.length; idx += 1) {
    const word = lexiconWords[idx];
    const len = word.length;
    if (len < RULES.minWordLength || len > RULES.maxWordLength) continue;
    if (usedWords.has(word)) continue;

    wCounts.fill(0);
    let bedOverlap = 0;
    let deficits = 0;
    let ok = true;

    for (let i = 0; i < len; i += 1) {
      const code = word.charCodeAt(i) - 65;
      if (code < 0 || code >= 26) { ok = false; break; }
      wCounts[code] += 1;
      if (wCounts[code] <= bedCounts[code]) {
        bedOverlap += 1;
      } else if (wCounts[code] > totalAvail[code]) {
        deficits += 1;
        if (deficits > wildCount) { ok = false; break; }
      }
    }

    if (!ok || bedOverlap < RULES.minInherited) continue;

    const tokens = matchWordToSources(word, currentSlots, caseTiles);
    if (!tokens) continue;

    const analysis = analyzeDraftTokens(tokens, currentSlots, caseTiles);
    const heatMult = computeHeatMultiplier(analysis.inheritedSlots);
    const ordersHit = evaluateActiveOrders(activeOrders, analysis, heatMult);
    const score = scoreMove(tokens, analysis, ordersHit);

    results.push({
      word,
      tokens,
      analysis,
      ordersHit,
      score,
    });
    if (results.length >= maxResults * 4) break;
  }

  results.sort((a, b) => b.score.totalPoints - a.score.totalPoints || b.word.length - a.word.length);
  return results.slice(0, maxResults);
}

/**
 * Quick check that a newly dealt Type Case has at least `minMoves` legal words
 * so players are never dealt an unwinnable hand.
 */
export function hasEnoughMoves(currentSlots, caseTiles, usedWords, lexiconWords, minMoves = 6) {
  const bedCounts = new Uint8Array(26);
  for (let i = 0; i < currentSlots.length; i += 1) {
    bedCounts[currentSlots[i].letter.charCodeAt(0) - 65] += 1;
  }
  const caseCounts = new Uint8Array(26);
  let wildCount = 0;
  for (let i = 0; i < caseTiles.length; i += 1) {
    if (caseTiles[i].wild) wildCount += 1;
    else caseCounts[caseTiles[i].letter.charCodeAt(0) - 65] += 1;
  }
  const totalAvail = new Uint8Array(26);
  for (let i = 0; i < 26; i += 1) totalAvail[i] = bedCounts[i] + caseCounts[i];

  let found = 0;
  const wCounts = new Uint8Array(26);
  for (let idx = 0; idx < lexiconWords.length; idx += 1) {
    const word = lexiconWords[idx];
    if (word.length < RULES.minWordLength || word.length > RULES.maxWordLength) continue;
    if (usedWords.has(word)) continue;
    wCounts.fill(0);
    let bedOverlap = 0;
    let deficits = 0;
    let ok = true;
    for (let i = 0; i < word.length; i += 1) {
      const code = word.charCodeAt(i) - 65;
      wCounts[code] += 1;
      if (wCounts[code] <= bedCounts[code]) bedOverlap += 1;
      else if (wCounts[code] > totalAvail[code]) {
        deficits += 1;
        if (deficits > wildCount) { ok = false; break; }
      }
    }
    if (!ok || bedOverlap < RULES.minInherited) continue;
    const tokens = matchWordToSources(word, currentSlots, caseTiles);
    if (tokens) {
      found += 1;
      if (found >= minMoves) return true;
    }
  }
  return false;
}

export function pickHintMove(currentSlots, caseTiles, usedWords, activeOrders, lexiconWords) {
  const moves = findValidMoves(currentSlots, caseTiles, usedWords, activeOrders, lexiconWords, 12);
  if (moves.length === 0) return null;
  // Pick a crisp, rewarding move (prefer top 2 or an order-completing move).
  return moves[0];
}
