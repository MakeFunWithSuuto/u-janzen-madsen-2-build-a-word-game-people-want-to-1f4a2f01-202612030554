/**
 * Three complete, end-to-end playable game modes for TYPEWELD:
 * - Proof Run: signature 10-turn high-score run with 3 live Press Orders
 * - Daily Edition: same date-seeded starting word, orders, and tile draw for everyone
 * - Forge Rush: 4-stage escalating target ladder awarding bonus turns & Wild slugs
 */

import { RULES } from './config.js';
import { getDailyEditionInfo } from './random.js';

export const RUSH_STAGES = [
  { stage: 1, name: 'Bronze Galley',   target: 1400, bonusTurns: 4 },
  { stage: 2, name: 'Silver Edition',  target: 3200, bonusTurns: 4 },
  { stage: 3, name: 'Gold Folio',      target: 5600, bonusTurns: 5 },
  { stage: 4, name: 'Master Press',    target: 8500, bonusTurns: 0 },
];

export const MODES = {
  proof: {
    id: 'proof',
    label: '10-Turn Proof',
    shortLabel: 'Proof Run',
    turns: RULES.defaultTurns,
    inkTokens: 2,
    description: '10 presses to forge the highest score and stamp Press Orders.',
  },
  daily: {
    id: 'daily',
    label: 'Daily Edition',
    shortLabel: 'Daily',
    turns: RULES.defaultTurns,
    inkTokens: 2,
    description: 'Today’s shared press seed — identical starting word and type draws.',
  },
  rush: {
    id: 'rush',
    label: 'Forge Rush',
    shortLabel: 'Forge Rush',
    turns: 6,
    inkTokens: 2,
    description: 'Beat 4 escalating Edition Targets to win extra turns and Wild slugs.',
  },
};

export function resolveModeSeed(modeId, explicitSeed = null) {
  if (explicitSeed !== null && explicitSeed !== undefined) {
    return { seed: explicitSeed, badge: modeId === 'daily' ? getDailyEditionInfo().label : MODES[modeId].shortLabel };
  }
  if (modeId === 'daily') {
    const daily = getDailyEditionInfo();
    return { seed: daily.seed, badge: daily.label };
  }
  const freshSeed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  return { seed: freshSeed, badge: MODES[modeId]?.shortLabel || 'Proof Run' };
}

export function advanceRushStage(score, stageIndex) {
  let nextIndex = stageIndex;
  let promotedStage = null;
  let bonusTurns = 0;
  let bonusInk = 0;
  while (nextIndex < RUSH_STAGES.length && score >= RUSH_STAGES[nextIndex].target) {
    promotedStage = RUSH_STAGES[nextIndex];
    bonusTurns += promotedStage.bonusTurns;
    bonusInk += 1;
    nextIndex += 1;
  }
  return {
    nextIndex,
    promotedStage,
    bonusTurns,
    bonusInk,
    clearedAll: nextIndex >= RUSH_STAGES.length,
  };
}
