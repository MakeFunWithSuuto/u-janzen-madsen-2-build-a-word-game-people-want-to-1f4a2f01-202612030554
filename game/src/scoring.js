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
