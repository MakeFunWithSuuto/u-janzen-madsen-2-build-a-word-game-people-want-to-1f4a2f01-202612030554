/**
 * Stateful TYPEWELD game session controller:
 * Manages current press-bed letters with Heat levels, 8-tile Type Case,
 * active Press Orders, composing stick draft queue, Ink Token rerolls,
 * Forge Rush stage progression, and the complete printed Proof Sheet ledger.
 */

import { RULES, SEED_WORDS } from './config.js';
import { advanceRushStage, MODES, resolveModeSeed } from './modes.js';
import { analyzeDraftTokens, buildNextPressSlots, validateMove } from './morph-engine.js';
import { createOrderDeck, evaluateActiveOrders } from './press-orders.js';
import { createRng, shuffleCopy } from './random.js';
import { buildEditionSummary, computeHeatMultiplier, scoreMove } from './scoring.js';
import { pickHintMove } from './solver.js';
import { dealPlayableCase, refillCaseAfterPrint } from './type-case.js';

export class BoardState {
  constructor(lexicon) {
    this.lexicon = lexicon;
    this.nextUid = 1;
    this.modeId = 'proof';
    this.bestScores = { proof: 0, daily: 0, rush: 0 };
    this.reset('proof');
  }

  uid() {
    this.nextUid += 1;
    return this.nextUid;
  }

  reset(modeId = this.modeId, explicitSeed = null) {
    this.modeId = MODES[modeId] ? modeId : 'proof';
    const mode = MODES[this.modeId];
    const { seed, badge } = resolveModeSeed(this.modeId, explicitSeed);

    this.seed = seed;
    this.modeBadge = badge;
    this.rng = createRng(seed);

    this.turn = 1;
    this.turnsLeft = mode.turns;
    this.totalTurnsPlayed = 0;
    this.score = 0;
    this.inkTokens = mode.inkTokens;
    this.hintsUsed = 0;
    this.quenchesTotal = 0;
    this.ordersCompleted = 0;
    this.recastsTotal = 0;
    this.bestWordEntry = null;
    this.peakMultiplier = 1.0;

    // Forge Rush stage tracking
    this.rushStageIndex = 0;
    this.rushClearedAll = false;

    // Pick seed word and initialize press bed at Heat 1 (with 1 Warm starter letter for immediate clarity)
    const startWord = SEED_WORDS[Math.floor(this.rng() * SEED_WORDS.length)];
    this.seedWord = startWord;
    this.usedWords = new Set([startWord]);
    this.currentSlots = startWord.split('').map((letter, index) => ({
      id: this.uid(),
      letter,
      heat: index === 0 ? 2 : 1,
      index,
      justHeated: false,
      fromCase: false,
    }));

    // Order deck & 3 visible active Press Orders
    this.orderDeck = createOrderDeck(this.rng);
    this.activeOrders = this.orderDeck.splice(0, 3);
    this.recentApprovedOrderIds = new Set();

    // Draft tokens on the Composing Stick
    this.draftTokens = [];
    this.preferBedOnType = true;
    this.pendingWildTileId = null;

    // Proof Sheet printed ledger
    this.ledger = [
      {
        turn: 0,
        word: startWord,
        mutation: null,
        points: 0,
        multiplier: 1,
        quenchPoints: 0,
        orders: [],
        isSeed: true,
      },
    ];

    this.status = 'playing'; // 'playing' | 'ended'
    this.feedback = {
      kind: 'info',
      text: `Keep 2+ letters from ${startWord} and spend 1+ Type Case tile to forge your first word.`,
    };
    this.lastEvent = null;

    this.caseTiles = dealPlayableCase(
      this.currentSlots,
      this.usedWords,
      this.lexicon.words,
      this.rng,
      () => this.uid(),
      0,
    );
    return this;
  }

  getUsedSourceIds() {
    const bed = new Set();
    const tray = new Set();
    for (let i = 0; i < this.draftTokens.length; i += 1) {
      const tok = this.draftTokens[i];
      if (tok.source === 'bed') bed.add(tok.sourceId);
      else if (tok.source === 'case') tray.add(tok.sourceId);
    }
    return { bed, tray };
  }

  addBedSlot(slotId) {
    if (this.status !== 'playing') return false;
    if (this.draftTokens.length >= RULES.maxWordLength) return false;
    const { bed } = this.getUsedSourceIds();
    if (bed.has(slotId)) return false;
    const slot = this.currentSlots.find((s) => s.id === slotId);
    if (!slot) return false;
    this.draftTokens.push({
      letter: slot.letter,
      source: 'bed',
      sourceId: slot.id,
      heat: slot.heat,
      wild: false,
      double: false,
    });
    this.pendingWildTileId = null;
    return true;
  }

  addCaseTile(tileId, wildLetter = null) {
    if (this.status !== 'playing') return false;
    if (this.draftTokens.length >= RULES.maxWordLength) return false;
    const { tray } = this.getUsedSourceIds();
    if (tray.has(tileId)) return false;
    const tile = this.caseTiles.find((t) => t.id === tileId);
    if (!tile) return false;

    if (tile.wild && !wildLetter) {
      this.pendingWildTileId = tile.id;
      this.feedback = { kind: 'info', text: 'Brass Wild selected — press any letter A–Z or pick one from the wild picker.' };
      return true;
    }

    const chosen = tile.wild ? wildLetter.toUpperCase() : tile.letter;
    this.draftTokens.push({
      letter: chosen,
      source: 'case',
      sourceId: tile.id,
      heat: 0,
      wild: tile.wild,
      double: tile.double,
    });
    this.pendingWildTileId = null;
    return true;
  }

  /**
   * Type a letter A–Z directly on the keyboard:
   * - If a Wild slug is waiting for a letter, assign it immediately.
   * - Otherwise smartly pull from Press Bed (hottest first) or Type Case.
   */
  typeLetter(rawChar) {
    if (this.status !== 'playing') return { ok: false, reason: 'Round finished' };
    const ch = rawChar.toUpperCase();
    if (!/^[A-Z]$/.test(ch)) return { ok: false, reason: '' };
    if (this.draftTokens.length >= RULES.maxWordLength) {
      return { ok: false, reason: `Press rail holds at most ${RULES.maxWordLength} letters` };
    }

    if (this.pendingWildTileId !== null) {
      const ok = this.addCaseTile(this.pendingWildTileId, ch);
      return { ok, source: 'case', wild: true };
    }

    const { bed, tray } = this.getUsedSourceIds();
    const bedCandidate = this.currentSlots
      .filter((s) => !bed.has(s.id) && s.letter === ch)
      .sort((a, b) => b.heat - a.heat || a.index - b.index)[0];

    const exactCaseCandidate = this.caseTiles
      .filter((t) => !tray.has(t.id) && !t.wild && t.letter === ch)
      .sort((a, b) => Number(b.double) - Number(a.double))[0];

    const wildCandidate = this.caseTiles.find((t) => !tray.has(t.id) && t.wild);

    // Pick according to preference (default: inherit hot bed letters first, unless already 2+ inherited and user toggled Tab)
    const first = this.preferBedOnType ? bedCandidate : exactCaseCandidate;
    const second = this.preferBedOnType ? exactCaseCandidate : bedCandidate;

    if (first) {
      if (first === bedCandidate) {
        this.addBedSlot(first.id);
        return { ok: true, source: 'bed' };
      }
      this.addCaseTile(first.id);
      return { ok: true, source: 'case' };
    }
    if (second) {
      if (second === bedCandidate) {
        this.addBedSlot(second.id);
        return { ok: true, source: 'bed' };
      }
      this.addCaseTile(second.id);
      return { ok: true, source: 'case' };
    }
    if (wildCandidate) {
      this.addCaseTile(wildCandidate.id, ch);
      return { ok: true, source: 'case', wild: true };
    }

    this.feedback = {
      kind: 'warn',
      text: `No unused "${ch}" on the Press Bed or Type Case — try another letter or Reroll Case.`,
    };
    return { ok: false, reason: `No "${ch}" available` };
  }

  removeDraftAt(index) {
    if (index < 0 || index >= this.draftTokens.length) return false;
    this.draftTokens.splice(index, 1);
    this.pendingWildTileId = null;
    return true;
  }

  popDraft() {
    if (this.pendingWildTileId !== null) {
      this.pendingWildTileId = null;
      return true;
    }
    if (this.draftTokens.length === 0) return false;
    this.draftTokens.pop();
    return true;
  }

  clearDraft() {
    this.draftTokens = [];
    this.pendingWildTileId = null;
  }

  toggleSourcePreference() {
    this.preferBedOnType = !this.preferBedOnType;
    this.feedback = {
      kind: 'info',
      text: this.preferBedOnType
        ? 'Typing pulls Inherited Press Bed letters first (press Tab to switch).'
        : 'Typing pulls Type Case tiles first (press Tab to switch).',
    };
  }

  shuffleCase() {
    this.caseTiles = shuffleCopy(this.caseTiles, this.rng);
  }

  rerollCase() {
    if (this.status !== 'playing') return false;
    if (this.inkTokens <= 0) {
      this.feedback = { kind: 'warn', text: 'No Ink Tokens left — stamp a Press Order to earn +1 Ink.' };
      return false;
    }
    this.inkTokens -= 1;
    this.clearDraft();
    const keepWilds = this.caseTiles.filter((t) => t.wild).length;
    this.caseTiles = dealPlayableCase(
      this.currentSlots,
      this.usedWords,
      this.lexicon.words,
      this.rng,
      () => this.uid(),
      Math.min(2, keepWilds),
    );
    this.feedback = { kind: 'info', text: `Fresh 8-tile Type Case dealt (${this.inkTokens} Ink left).` };
    return true;
  }

  applyHint() {
    if (this.status !== 'playing') return null;
    const hint = pickHintMove(this.currentSlots, this.caseTiles, this.usedWords, this.activeOrders, this.lexicon.words);
    if (!hint) {
      this.feedback = { kind: 'warn', text: 'No move found with this case — use Reroll Case for fresh tiles.' };
      return null;
    }
    this.draftTokens = hint.tokens.map((t) => ({ ...t }));
    this.pendingWildTileId = null;
    this.hintsUsed += 1;
    this.feedback = {
      kind: 'info',
      text: `Press Assist drafted "${hint.word}" (${hint.analysis.mutation.label}, est. +${hint.score.totalPoints} pts). Press Enter to print!`,
    };
    return hint;
  }

  getLivePreview() {
    const analysis = analyzeDraftTokens(this.draftTokens, this.currentSlots, this.caseTiles);
    const heatMultiplier = computeHeatMultiplier(analysis.inheritedSlots);
    const ordersHit = evaluateActiveOrders(this.activeOrders, analysis, heatMultiplier);
    const score = scoreMove(this.draftTokens, analysis, ordersHit);
    return { analysis, score, ordersHit };
  }

  /**
   * Print (submit) the drafted word on the Composing Stick.
   * Updates Press Bed heats, refreshes spent Type Case tiles, mints Wild slugs on Quench,
   * stamps completed Press Orders, and advances turn / Rush stage / End state.
   */
  submitDraft() {
    if (this.status !== 'playing') return { ok: false, reason: 'Round has ended' };
    const check = validateMove(
      this.draftTokens,
      this.currentSlots,
      this.caseTiles,
      this.usedWords,
      (w) => this.lexicon.has(w),
    );
    if (!check.ok) {
      this.feedback = { kind: 'error', text: check.reason };
      return { ok: false, reason: check.reason };
    }

    const { analysis } = check;
    const heatMultiplier = computeHeatMultiplier(analysis.inheritedSlots);
    const completedOrders = evaluateActiveOrders(this.activeOrders, analysis, heatMultiplier);
    const scoreDetail = scoreMove(this.draftTokens, analysis, completedOrders);

    this.score += scoreDetail.totalPoints;
    this.usedWords.add(analysis.word);
    this.totalTurnsPlayed += 1;
    this.turnsLeft -= 1;
    this.quenchesTotal += analysis.quenchedSlots.length;
    this.ordersCompleted += completedOrders.length;
    if (analysis.mutation.id === 'RECAST') this.recastsTotal += 1;
    if (scoreDetail.combinedMultiplier > this.peakMultiplier) {
      this.peakMultiplier = scoreDetail.combinedMultiplier;
    }

    const ledgerEntry = {
      turn: this.totalTurnsPlayed,
      word: analysis.word,
      mutation: analysis.mutation,
      points: scoreDetail.totalPoints,
      corePoints: scoreDetail.coreWordPoints,
      multiplier: scoreDetail.combinedMultiplier,
      heatMultiplier: scoreDetail.heatMultiplier,
      quenchPoints: scoreDetail.quenchPoints,
      quenchedLetters: analysis.quenchedSlots.map((s) => s.letter),
      orders: completedOrders.map((o) => o.title),
      isSeed: false,
    };
    this.ledger.push(ledgerEntry);
    if (!this.bestWordEntry || ledgerEntry.points > this.bestWordEntry.points) {
      this.bestWordEntry = ledgerEntry;
    }

    // Apply Press Order perks (+1 Ink capped at maxInkTokens, +1 Turn, or +1 Brass Wild)
    const currentWilds = this.caseTiles.filter((t) => !analysis.usedCaseIds.has(t.id) && t.wild).length;
    let bonusWilds = analysis.quenchedSlots.length > 0 && currentWilds < 1 ? 1 : 0;
    const perkNotes = [];
    for (let i = 0; i < completedOrders.length; i += 1) {
      const ord = completedOrders[i];
      if (ord.perkType === 'ink') {
        this.inkTokens = Math.min(RULES.maxInkTokens, this.inkTokens + 1);
        perkNotes.push('+1 Ink');
      } else if (ord.perkType === 'turn') {
        this.turnsLeft += 1;
        perkNotes.push('+1 Turn');
      } else if (ord.perkType === 'wild') {
        if (currentWilds + bonusWilds < 2) bonusWilds += 1;
        perkNotes.push('+1 Wild');
      }
    }

    // Rotate completed orders out and draw replacements
    const completedIds = new Set(completedOrders.map((o) => o.id));
    this.recentApprovedOrderIds = completedIds;
    if (completedOrders.length > 0) {
      const onTable = new Set(this.activeOrders.filter((o) => !completedIds.has(o.id)).map((o) => o.id));
      this.activeOrders = this.activeOrders.map((ord) => {
        if (!completedIds.has(ord.id)) return ord;
        const replacement = this.drawFreshOrder(onTable, ord.id);
        onTable.add(replacement.id);
        return replacement;
      });
    }

    // Advance Press Bed letters (inherited heat +1, new case tiles enter at heat 1)
    this.currentSlots = buildNextPressSlots(this.draftTokens, this.currentSlots, () => this.uid());

    // Replace spent Case tiles, ensuring playability and minting bonus Wilds from Quenches
    this.caseTiles = refillCaseAfterPrint(
      this.caseTiles,
      analysis.usedCaseIds,
      this.currentSlots,
      this.usedWords,
      this.lexicon.words,
      this.rng,
      () => this.uid(),
      bonusWilds,
    );

    // Check Forge Rush stage promotion
    let promotedStage = null;
    if (this.modeId === 'rush') {
      const rush = advanceRushStage(this.score, this.rushStageIndex);
      promotedStage = rush.promotedStage;
      this.rushStageIndex = rush.nextIndex;
      this.turnsLeft += rush.bonusTurns;
      this.inkTokens = Math.min(RULES.maxInkTokens, this.inkTokens + rush.bonusInk);
      if (rush.clearedAll) this.rushClearedAll = true;
    }

    this.draftTokens = [];
    this.pendingWildTileId = null;

    // Compose full accessible announcement + concise single-line bar hint (avoid duplicating the burst banner)
    const parts = [`Printed ${analysis.word} · ${analysis.mutation.label} (${scoreDetail.combinedMultiplier}x) → +${scoreDetail.totalPoints} pts`];
    if (scoreDetail.quenchPoints > 0) {
      parts.push(`QUENCH BURST +${scoreDetail.quenchPoints} & Wild Slug forged!`);
    }
    if (completedOrders.length > 0) {
      parts.push(`Stamped ${completedOrders.map((o) => o.title).join(', ')} (${perkNotes.join(', ')})`);
    }
    if (promotedStage) {
      parts.push(`Promoted past ${promotedStage.name}!`);
    }
    const barLead = completedOrders.length > 0
      ? `Stamped ${completedOrders.map((o) => o.title).join(', ')} (${perkNotes.join(', ')})`
      : promotedStage
        ? `Promoted past ${promotedStage.name}`
        : `Printed ${analysis.word}`;
    this.feedback = {
      kind: 'success',
      text: parts.join(' — '),
      bar: `${barLead} · Keep 2+ letters from ${analysis.word} for your next word.`,
    };

    if (this.turnsLeft <= 0 || (this.modeId === 'rush' && this.rushClearedAll)) {
      this.status = 'ended';
      if (this.score > (this.bestScores[this.modeId] || 0)) {
        this.bestScores[this.modeId] = this.score;
      }
    } else {
      this.turn += 1;
    }

    this.lastEvent = {
      type: 'print',
      word: analysis.word,
      mutation: analysis.mutation,
      scoreDetail,
      completedOrders,
      promotedStage,
      ended: this.status === 'ended',
    };

    return { ok: true, event: this.lastEvent };
  }

  /** Next order from the deck that is not already on the table and is not the one just stamped. */
  drawFreshOrder(onTable, stampedId) {
    for (let pass = 0; pass < 2; pass += 1) {
      const at = this.orderDeck.findIndex((o) => !onTable.has(o.id) && o.id !== stampedId);
      if (at >= 0) return this.orderDeck.splice(at, 1)[0];
      this.orderDeck = createOrderDeck(this.rng);
    }
    return this.orderDeck.shift();
  }

  getSummary() {
    return buildEditionSummary(this, MODES[this.modeId]);
  }
}
