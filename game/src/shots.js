/**
 * Deterministic screenshot scene stager (?shot=howto|play|combo|end&seed=...):
 * Plays real TYPEWELD rules forward through the offline lexicon and solver so every
 * screenshot shows genuine, reproducible gameplay, varied mutations, and everyday words.
 */

import { findValidMoves } from './solver.js';

/**
 * Pick a crisp, human-relatable 5-to-7 letter everyday word move that showcases
 * a rich mix of mutations (GROW, RECAST, WELD, SWAP, TRIM) and Quench bursts.
 */
function pickShowcaseMove(board, lexicon, stepIndex, options = {}) {
  const { preferQuench = false, desiredMutation = null } = options;
  const moves = findValidMoves(
    board.currentSlots,
    board.caseTiles,
    board.usedWords,
    board.activeOrders,
    lexicon.words,
    140,
  );
  if (moves.length === 0) return null;

  // Prefer crisp 5-to-7 letter everyday words over obscure 8-10 letter words
  const everyday = moves.filter(
    (m) => m.word.length >= 5 && m.word.length <= 7 && !/^(EX|IN|UN|RE).{5,}/.test(m.word),
  );
  const crisp = everyday.length >= 3 ? everyday : moves.filter((m) => m.word.length >= 5 && m.word.length <= 7);
  const pool = crisp.length >= 2 ? crisp : moves;

  if (preferQuench) {
    const q = pool.find((m) => m.analysis.quenchedSlots.length > 0 && m.ordersHit.length > 0)
      || pool.find((m) => m.analysis.quenchedSlots.length > 0);
    if (q) return q;
  }

  if (desiredMutation) {
    const byMut = pool.find((m) => m.analysis.mutation.id === desiredMutation);
    if (byMut) return byMut;
  }

  // Rotate mutation styles so the Proof Sheet displays the game's full wordplay range
  const targetCycle = ['GROW', 'RECAST', 'WELD', 'SWAP', 'TRIM', 'RECAST', 'WELD', 'GROW'];
  const cycleMut = targetCycle[stepIndex % targetCycle.length];
  const matched = pool.find((m) => m.analysis.mutation.id === cycleMut);
  if (matched) return matched;

  const orderMove = pool.find((m) => m.ordersHit.length > 0);
  return orderMove || pool[0];
}

function advanceTurns(board, lexicon, targetTurns) {
  for (let t = 0; t < targetTurns && board.status === 'playing'; t += 1) {
    const preferQuench = t >= 3 && t % 2 === 1;
    const move = pickShowcaseMove(board, lexicon, t, { preferQuench });
    if (!move) {
      if (!board.rerollCase()) break;
      continue;
    }
    board.draftTokens = move.tokens.map((tok) => ({ ...tok }));
    board.submitDraft();
  }
}

/**
 * Play 4 showcase turns, then walk forward until a move that quenches a Hot letter is available.
 * Returns that move undrafted, so 'play' can show it mid-draft and 'combo' can print it.
 */
function advanceToQuenchClimax(board, lexicon) {
  advanceTurns(board, lexicon, 4);
  for (let step = 0; step < 4 && board.status === 'playing'; step += 1) {
    const candidate = pickShowcaseMove(board, lexicon, 4 + step, { preferQuench: true });
    if (!candidate) return null;
    if (candidate.analysis.quenchedSlots.length > 0) return candidate;
    board.draftTokens = candidate.tokens.map((tok) => ({ ...tok }));
    board.submitDraft();
  }
  return board.status === 'playing' ? pickShowcaseMove(board, lexicon, 6, { preferQuench: true }) : null;
}

export function stageShotScene(shotName, seedValue, board, lexicon) {
  const seed = Number.isFinite(seedValue) && seedValue > 0 ? seedValue : 2026;
  board.reset('proof', seed);

  if (shotName === 'howto' || shotName === 'start') {
    // Keep a clean Turn 1/10 starting board behind the How-to-Play plate
    return { showHelp: true, highlightBurst: null };
  }

  if (shotName === 'play') {
    // The same climax move the 'combo' shot prints, caught one keypress earlier while it is still a draft
    const climax = advanceToQuenchClimax(board, lexicon);
    if (climax) {
      board.draftTokens = climax.tokens.map((tok) => ({ ...tok }));
      board.feedback = {
        kind: 'info',
        text: `Drafting "${climax.word}" — ${climax.analysis.inheritedCount} kept from the bed, ${climax.analysis.caseCount} from the Case (${climax.analysis.mutation.label} ${climax.score.combinedMultiplier}x). Press Enter to print!`,
      };
    }
    return { showHelp: false, highlightBurst: null };
  }

  if (shotName === 'combo') {
    const climax = advanceToQuenchClimax(board, lexicon);
    if (climax && board.status === 'playing') {
      board.draftTokens = climax.tokens.map((tok) => ({ ...tok }));
      const res = board.submitDraft();
      if (res.ok && res.event) {
        const d = res.event.scoreDetail;
        const subParts = [`${res.event.mutation.label} ${d.combinedMultiplier}x`];
        if (d.quenchPoints > 0) subParts.push(`QUENCH +${d.quenchPoints} · WILD ★ FORGED`);
        if (res.event.completedOrders.length > 0) subParts.push('ORDER APPROVED');
        return {
          showHelp: false,
          highlightBurst: {
            title: `${res.event.word}  +${d.totalPoints}`,
            subtitle: subParts.join(' · '),
            color: d.quenchPoints > 0 ? '#EA6B2C' : '#E6A82E',
          },
        };
      }
    }
    return { showHelp: false, highlightBurst: null };
  }

  if (shotName === 'end') {
    let safety = 0;
    while (board.status === 'playing' && safety < 24) {
      const move = pickShowcaseMove(board, lexicon, safety, { preferQuench: safety >= 3 && safety % 3 === 0 });
      safety += 1;
      if (!move) {
        if (!board.rerollCase()) break;
        continue;
      }
      board.draftTokens = move.tokens.map((tok) => ({ ...tok }));
      board.submitDraft();
    }
    return { showHelp: false, highlightBurst: null };
  }

  return { showHelp: true, highlightBurst: null };
}
