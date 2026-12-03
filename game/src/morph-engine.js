/**
 * Core TYPEWELD wordplay engine:
 * - Resolves which draft letters inherit from the current press word vs. spend Type Case tiles
 * - Prioritizes hottest inherited slugs and handles Brass Wild (*) tiles
 * - Classifies the five wordplay mutations (RECAST, WELD, GROW, TRIM, SWAP)
 * - Detects Quench Bursts when Hot (3+) or Molten (4) letters are released
 * - Validates every move with actionable, human-readable feedback
 */

import { MUTATIONS, RULES } from './config.js';

/**
 * Longest increasing subsequence length for original press-bed indices
 * of inherited letters. If inherited letters break sequential order,
 * the player performed a true anagram RECAST.
 */
function longestOrderedSubsequence(indices) {
  if (indices.length === 0) return 0;
  const tails = [];
  for (let i = 0; i < indices.length; i += 1) {
    const val = indices[i];
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < val) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = val;
  }
  return tails.length;
}

/**
 * Given an explicit draft array of placed tokens (from clicks or typing),
 * analyze its inheritance, case spend, quenched letters, and mutation type.
 */
export function analyzeDraftTokens(draftTokens, currentSlots, caseTiles) {
  const inheritedSlots = [];
  const usedInheritedIds = new Set();
  const usedCaseIds = new Set();
  const usedCaseTiles = [];
  const inheritedOrderIndices = [];
  let wildUsed = 0;
  let doubleTilesUsed = 0;

  for (let i = 0; i < draftTokens.length; i += 1) {
    const token = draftTokens[i];
    if (token.source === 'bed') {
      const slot = currentSlots.find((s) => s.id === token.sourceId);
      if (slot) {
        inheritedSlots.push(slot);
        usedInheritedIds.add(slot.id);
        inheritedOrderIndices.push(slot.index);
      }
    } else if (token.source === 'case') {
      const tile = caseTiles.find((t) => t.id === token.sourceId);
      if (tile) {
        usedCaseTiles.push({ ...tile, letter: token.letter });
        usedCaseIds.add(tile.id);
        if (tile.wild) wildUsed += 1;
        if (tile.double) doubleTilesUsed += 1;
      }
    }
  }

  const droppedSlots = currentSlots.filter((s) => !usedInheritedIds.has(s.id));
  const quenchedSlots = droppedSlots.filter((s) => s.heat >= RULES.quenchHeatThreshold);

  const word = draftTokens.map((t) => t.letter).join('');
  const prevLen = currentSlots.length;
  const nextLen = draftTokens.length;
  const inheritedCount = inheritedSlots.length;
  const caseCount = usedCaseTiles.length;

  const orderedCount = longestOrderedSubsequence(inheritedOrderIndices);
  const isAnagramRecast = inheritedCount >= 3 && orderedCount < inheritedCount;

  let mutation = MUTATIONS.SWAP;
  if (isAnagramRecast) {
    mutation = MUTATIONS.RECAST;
  } else if (caseCount >= 3 && inheritedCount >= RULES.minInherited) {
    mutation = MUTATIONS.WELD;
  } else if (nextLen > prevLen) {
    mutation = MUTATIONS.GROW;
  } else if (nextLen < prevLen) {
    mutation = MUTATIONS.TRIM;
  } else {
    mutation = MUTATIONS.SWAP;
  }

  return {
    word,
    prevLen,
    nextLen,
    lengthDelta: nextLen - prevLen,
    inheritedCount,
    caseCount,
    inheritedSlots,
    usedCaseTiles,
    usedInheritedIds,
    usedCaseIds,
    droppedSlots,
    quenchedSlots,
    wildUsed,
    doubleTilesUsed,
    isAnagramRecast,
    mutation,
  };
}

/**
 * Automatically match a plain uppercase word string to the best assignment
 * of current press-bed slots (preferring higher heat) and Type Case tiles
 * (preferring double-value tiles, saving wilds for last).
 * Returns null if the word cannot be constructed legally from available tiles.
 */
export function matchWordToSources(word, currentSlots, caseTiles) {
  const letters = word.toUpperCase().split('');
  const availableBed = currentSlots
    .map((s) => ({ ...s }))
    .sort((a, b) => b.heat - a.heat || a.index - b.index);
  const availableCase = caseTiles.map((t) => ({ ...t }));

  // Try to greedily assign each letter to bed first to maximize inherited heat,
  // while ensuring at least minCaseUsed comes from the Type Case if possible.
  const bedTaken = new Set();
  const caseTaken = new Set();
  const tokens = new Array(letters.length);

  // Pass 1: letters NOT on the bed MUST come from case (exact match first, then wild).
  const bedLetterCounts = new Map();
  for (const s of availableBed) {
    bedLetterCounts.set(s.letter, (bedLetterCounts.get(s.letter) || 0) + 1);
  }

  // First assign every position: prefer bed if available, else case exact, else case wild.
  for (let i = 0; i < letters.length; i += 1) {
    const ch = letters[i];
    const bedIdx = availableBed.findIndex((s) => !bedTaken.has(s.id) && s.letter === ch);
    if (bedIdx !== -1) {
      const slot = availableBed[bedIdx];
      bedTaken.add(slot.id);
      tokens[i] = { letter: ch, source: 'bed', sourceId: slot.id, heat: slot.heat };
      continue;
    }
    const exactCaseIdx = availableCase.findIndex(
      (t) => !caseTaken.has(t.id) && !t.wild && t.letter === ch,
    );
    if (exactCaseIdx !== -1) {
      const tile = availableCase[exactCaseIdx];
      caseTaken.add(tile.id);
      tokens[i] = { letter: ch, source: 'case', sourceId: tile.id, heat: 0, double: tile.double, wild: false };
      continue;
    }
    const wildIdx = availableCase.findIndex((t) => !caseTaken.has(t.id) && t.wild);
    if (wildIdx !== -1) {
      const tile = availableCase[wildIdx];
      caseTaken.add(tile.id);
      tokens[i] = { letter: ch, source: 'case', sourceId: tile.id, heat: 0, double: tile.double, wild: true };
      continue;
    }
    return null;
  }

  // Pass 2: If all letters came from the bed (0 case used), swap the coolest
  // bed letter that also exists in the Type Case so minCaseUsed >= 1 is satisfied.
  if (caseTaken.size === 0 && bedTaken.size > RULES.minInherited) {
    let swapped = false;
    // Prefer swapping the lowest-heat inherited letter into a matching case tile.
    const bedIndices = tokens
      .map((tok, idx) => ({ tok, idx }))
      .filter((x) => x.tok.source === 'bed')
      .sort((a, b) => a.tok.heat - b.tok.heat);

    for (const { tok, idx } of bedIndices) {
      const matchCase = availableCase.find((t) => !caseTaken.has(t.id) && !t.wild && t.letter === tok.letter);
      if (matchCase) {
        bedTaken.delete(tok.sourceId);
        caseTaken.add(matchCase.id);
        tokens[idx] = { letter: tok.letter, source: 'case', sourceId: matchCase.id, heat: 0, double: matchCase.double, wild: false };
        swapped = true;
        break;
      }
    }
    if (!swapped) {
      const wildTile = availableCase.find((t) => !caseTaken.has(t.id) && t.wild);
      if (wildTile && bedIndices.length > 0) {
        const { tok, idx } = bedIndices[0];
        bedTaken.delete(tok.sourceId);
        caseTaken.add(wildTile.id);
        tokens[idx] = { letter: tok.letter, source: 'case', sourceId: wildTile.id, heat: 0, double: wildTile.double, wild: true };
      }
    }
  }

  if (bedTaken.size < RULES.minInherited || caseTaken.size < RULES.minCaseUsed) {
    return null;
  }
  return tokens;
}

/**
 * Validate a drafted word against all TYPEWELD rules and the offline lexicon.
 * Returns { ok, reason, analysis }.
 */
export function validateMove(draftTokens, currentSlots, caseTiles, usedWords, isWordValid) {
  const analysis = analyzeDraftTokens(draftTokens, currentSlots, caseTiles);
  const { word, inheritedCount, caseCount } = analysis;

  if (word.length < RULES.minWordLength) {
    return {
      ok: false,
      reason: `Need at least ${RULES.minWordLength} letters to print a word`,
      analysis,
    };
  }
  if (word.length > RULES.maxWordLength) {
    return {
      ok: false,
      reason: `Press rail holds at most ${RULES.maxWordLength} letters`,
      analysis,
    };
  }
  if (inheritedCount < RULES.minInherited) {
    return {
      ok: false,
      reason: `Keep at least ${RULES.minInherited} letters from the current word`,
      analysis,
    };
  }
  if (caseCount < RULES.minCaseUsed) {
    return {
      ok: false,
      reason: `Spend at least ${RULES.minCaseUsed} tile from your Type Case`,
      analysis,
    };
  }
  if (usedWords.has(word)) {
    return {
      ok: false,
      reason: `"${word}" was already printed in this edition`,
      analysis,
    };
  }
  if (!isWordValid(word)) {
    return {
      ok: false,
      reason: `"${word}" is not in the press lexicon — try another spelling`,
      analysis,
    };
  }

  return { ok: true, reason: '', analysis };
}

/**
 * Compute the next Press Bed slots after printing a valid move:
 * inherited letters advance +1 Heat (up to maxHeat), new Case letters enter at Heat 1.
 */
export function buildNextPressSlots(draftTokens, currentSlots, nextIdFn) {
  const prevMap = new Map(currentSlots.map((s) => [s.id, s]));
  return draftTokens.map((token, index) => {
    if (token.source === 'bed') {
      const prev = prevMap.get(token.sourceId);
      const nextHeat = Math.min(RULES.maxHeat, (prev ? prev.heat : 1) + 1);
      return {
        id: nextIdFn(),
        letter: token.letter,
        heat: nextHeat,
        index,
        justHeated: true,
        fromCase: false,
      };
    }
    return {
      id: nextIdFn(),
      letter: token.letter,
      heat: 1,
      index,
      justHeated: false,
      fromCase: true,
      wasWild: Boolean(token.wild),
    };
  });
}
