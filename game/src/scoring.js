/**
 * Transparent TYPEWELD scoring calculator:
 * Breaks every printed word into readable pieces — base letter points,
 * Heat Chain multiplier, Mutation multiplier, length bonus, Quench bursts,
 * and Press Order bounties — so players understand every point earned.
 */

import { HEAT_TIERS, LETTER_VALUES, PRINTER_RANKS } from './config.js';

export function computeHeatMultiplier(inheritedSlots) {
  let bonus = 0;
  for (let i = 0; i < inheritedSlots.length; i += 1) {
    const tier = HEAT_TIERS[inheritedSlots[i].heat] || HEAT_TIERS[1];
    bonus += tier.heatBonus;
  }
  return Number((1 + bonus).toFixed(2));
}

export function scoreMove(draftTokens, analysis, completedOrders = []) {
  let baseLetterPoints = 0;
  for (let i = 0; i < draftTokens.length; i += 1) {
    const tok = draftTokens[i];
    const raw = LETTER_VALUES[tok.letter] || 15;
    baseLetterPoints += tok.double ? raw * 2 : raw;
  }

  // Length craft bonus rewards longer printed slugs cleanly.
  const lengthBonus = analysis.word.length >= 6 ? (analysis.word.length - 5) * 35 : 0;

  const heatMultiplier = computeHeatMultiplier(analysis.inheritedSlots);
  const mutationMultiplier = analysis.mutation.multiplier;
  const combinedMultiplier = Number((heatMultiplier * mutationMultiplier).toFixed(2));

  const coreWordPoints = Math.round((baseLetterPoints + lengthBonus) * combinedMultiplier);

  // Quench bursts pay out immediately when dropping Hot (3) or Molten (4) letters.
  let quenchPoints = 0;
  for (let i = 0; i < analysis.quenchedSlots.length; i += 1) {
    const tier = HEAT_TIERS[analysis.quenchedSlots[i].heat];
    if (tier) quenchPoints += tier.quenchPoints;
  }

  let orderPoints = 0;
  for (let i = 0; i < completedOrders.length; i += 1) {
    orderPoints += completedOrders[i].rewardPoints;
  }

  const totalPoints = coreWordPoints + quenchPoints + orderPoints;

  return {
    baseLetterPoints,
    lengthBonus,
    heatMultiplier,
    mutationMultiplier,
    combinedMultiplier,
    coreWordPoints,
    quenchPoints,
    orderPoints,
    totalPoints,
    quenchedCount: analysis.quenchedSlots.length,
    completedOrders,
  };
}

export function getPrinterRank(score) {
  for (let i = 0; i < PRINTER_RANKS.length; i += 1) {
    if (score >= PRINTER_RANKS[i].minScore) return PRINTER_RANKS[i];
  }
  return PRINTER_RANKS[PRINTER_RANKS.length - 1];
}

export function getRankProgress(score) {
  let idx = PRINTER_RANKS.length - 1;
  for (let i = 0; i < PRINTER_RANKS.length; i += 1) {
    if (score >= PRINTER_RANKS[i].minScore) {
      idx = i;
      break;
    }
  }
  const current = PRINTER_RANKS[idx];
  const next = idx > 0 ? PRINTER_RANKS[idx - 1] : null;
  if (!next) {
    return { current, next: null, percent: 100, remaining: 0 };
  }
  const span = Math.max(1, next.minScore - current.minScore);
  const percent = Math.max(0, Math.min(100, Math.round(((score - current.minScore) / span) * 100)));
  return { current, next, percent, remaining: Math.max(0, next.minScore - score) };
}

export function buildEditionSummary(board, mode) {
  const rank = getPrinterRank(board.score);
  const printedEntries = board.ledger.filter((e) => !e.isSeed);
  const avgScore = printedEntries.length > 0 ? Math.round(board.score / printedEntries.length) : 0;
  const longestWord = printedEntries.reduce(
    (best, e) => (!best || e.word.length > best.word.length ? e : best),
    null,
  );
  return {
    mode,
    modeBadge: board.modeBadge,
    score: board.score,
    bestScore: Math.max(board.score, board.bestScores[board.modeId] || 0),
    rank,
    wordsPrinted: printedEntries.length,
    avgScore,
    bestWord: board.bestWordEntry,
    longestWord,
    quenchesTotal: board.quenchesTotal,
    ordersCompleted: board.ordersCompleted,
    recastsTotal: board.recastsTotal,
    peakMultiplier: board.peakMultiplier,
    rushStageIndex: board.rushStageIndex,
    rushClearedAll: board.rushClearedAll,
    ledger: board.ledger,
  };
}
