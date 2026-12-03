/**
 * Composing Stick draft manipulation and keyboard letter resolution:
 * Manages the active draft queue, tracks which Press Bed slots and Type Case tiles
 * are currently claimed, and resolves typed A–Z keys according to Bed/Case priority.
 */

import { RULES } from './config.js';

export function getUsedSourceIds(draftTokens) {
  const bed = new Set();
  const tray = new Set();
  for (let i = 0; i < draftTokens.length; i += 1) {
    const tok = draftTokens[i];
    if (tok.source === 'bed') bed.add(tok.sourceId);
    else if (tok.source === 'case') tray.add(tok.sourceId);
  }
  return { bed, tray };
}

export function addBedSlotToDraft(board, slotId) {
  if (board.status !== 'playing') return false;
  if (board.draftTokens.length >= RULES.maxWordLength) return false;
  const { bed } = getUsedSourceIds(board.draftTokens);
  if (bed.has(slotId)) return false;
  const slot = board.currentSlots.find((s) => s.id === slotId);
  if (!slot) return false;
  board.draftTokens.push({
    letter: slot.letter,
    source: 'bed',
    sourceId: slot.id,
    heat: slot.heat,
    wild: false,
    double: false,
  });
  board.pendingWildTileId = null;
  return true;
}

export function addCaseTileToDraft(board, tileId, wildLetter = null) {
  if (board.status !== 'playing') return false;
  if (board.draftTokens.length >= RULES.maxWordLength) return false;
  const { tray } = getUsedSourceIds(board.draftTokens);
  if (tray.has(tileId)) return false;
  const tile = board.caseTiles.find((t) => t.id === tileId);
  if (!tile) return false;

  if (tile.wild && !wildLetter) {
    board.pendingWildTileId = tile.id;
    board.feedback = {
      kind: 'info',
      text: 'Brass Wild selected — press any letter A–Z or pick one from the wild picker.',
    };
    return true;
  }

  const chosen = tile.wild ? wildLetter.toUpperCase() : tile.letter;
  board.draftTokens.push({
    letter: chosen,
    source: 'case',
    sourceId: tile.id,
    heat: 0,
    wild: tile.wild,
    double: tile.double,
  });
  board.pendingWildTileId = null;
  return true;
}

/**
 * Resolve a typed A–Z key against the Press Bed (hottest matching slot first)
 * and the Type Case (2x matching tile first, then Brass Wild fallback).
 */
export function resolveTypedLetter(board, rawChar) {
  if (board.status !== 'playing') return { ok: false, reason: 'Round finished' };
  const ch = rawChar.toUpperCase();
  if (!/^[A-Z]$/.test(ch)) return { ok: false, reason: '' };
  if (board.draftTokens.length >= RULES.maxWordLength) {
    return { ok: false, reason: `Press rail holds at most ${RULES.maxWordLength} letters` };
  }

  if (board.pendingWildTileId !== null) {
    const ok = addCaseTileToDraft(board, board.pendingWildTileId, ch);
    return { ok, source: 'case', wild: true };
  }

  const { bed, tray } = getUsedSourceIds(board.draftTokens);
  const bedCandidate = board.currentSlots
    .filter((s) => !bed.has(s.id) && s.letter === ch)
    .sort((a, b) => b.heat - a.heat || a.index - b.index)[0];

  const exactCaseCandidate = board.caseTiles
    .filter((t) => !tray.has(t.id) && !t.wild && t.letter === ch)
    .sort((a, b) => Number(b.double) - Number(a.double))[0];

  const wildCandidate = board.caseTiles.find((t) => !tray.has(t.id) && t.wild);

  const first = board.preferBedOnType ? bedCandidate : exactCaseCandidate;
  const second = board.preferBedOnType ? exactCaseCandidate : bedCandidate;

  if (first) {
    if (first === bedCandidate) {
      addBedSlotToDraft(board, first.id);
      return { ok: true, source: 'bed' };
    }
    addCaseTileToDraft(board, first.id);
    return { ok: true, source: 'case' };
  }
  if (second) {
    if (second === bedCandidate) {
      addBedSlotToDraft(board, second.id);
      return { ok: true, source: 'bed' };
    }
    addCaseTileToDraft(board, second.id);
    return { ok: true, source: 'case' };
  }
  if (wildCandidate) {
    addCaseTileToDraft(board, wildCandidate.id, ch);
    return { ok: true, source: 'case', wild: true };
  }

  board.feedback = {
    kind: 'warn',
    text: `No unused "${ch}" on the Press Bed or Type Case — try another letter or Reroll Case.`,
  };
  return { ok: false, reason: `No "${ch}" available` };
}

export function removeDraftTokenAt(board, index) {
  if (index < 0 || index >= board.draftTokens.length) return false;
  board.draftTokens.splice(index, 1);
  board.pendingWildTileId = null;
  return true;
}

export function popDraftToken(board) {
  if (board.pendingWildTileId !== null) {
    board.pendingWildTileId = null;
    return true;
  }
  if (board.draftTokens.length === 0) return false;
  board.draftTokens.pop();
  return true;
}
