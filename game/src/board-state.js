/**
 * Stateful TYPEWELD game session controller:
 * Orchestrates press-bed letters with Heat levels, 8-tile Type Case,
 * active Press Orders, Ink Token rerolls, Forge Rush progression,
 * and the complete printed Proof Sheet ledger.
 */

import { RULES, SEED_WORDS } from './config.js';
import {
  addBedSlotToDraft,
  addCaseTileToDraft,
  getUsedSourceIds,
  popDraftToken,
  removeDraftTokenAt,
  resolveTypedLetter,
} from './draft-controller.js';
import {
  formatHintFeedback,
  formatInitialFeedback,
  formatPrintFeedback,
  formatRerollFeedback,
  formatSourcePreferenceFeedback,
} from './feedback-copy.js';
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

    this.rushStageIndex = 0;
    this.rushClearedAll = false;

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

    this.orderDeck = createOrderDeck(this.rng);
    this.activeOrders = this.orderDeck.splice(0, 3);
    this.recentApprovedOrderIds = new Set();

    this.draftTokens = [];
    this.preferBedOnType = true;
    this.pendingWildTileId = null;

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

    this.status = 'playing';
    this.feedback = formatInitialFeedback(startWord);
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
    return getUsedSourceIds(this.draftTokens);
  }

  addBedSlot(slotId) {
    return addBedSlotToDraft(this, slotId);
  }

  addCaseTile(tileId, wildLetter = null) {
    return addCaseTileToDraft(this, tileId, wildLetter);
  }

  typeLetter(rawChar) {
    return resolveTypedLetter(this, rawChar);
  }

  removeDraftAt(index) {
    return removeDraftTokenAt(this, index);
  }

  popDraft() {
    return popDraftToken(this);
  }

  clearDraft() {
    this.draftTokens = [];
    this.pendingWildTileId = null;
  }

  toggleSourcePreference() {
    this.preferBedOnType = !this.preferBedOnType;
    this.feedback = formatSourcePreferenceFeedback(this.preferBedOnType);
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
    this.feedback = formatRerollFeedback(this.inkTokens);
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
    this.feedback = formatHintFeedback(hint);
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

    this.currentSlots = buildNextPressSlots(this.draftTokens, this.currentSlots, () => this.uid());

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

    this.feedback = formatPrintFeedback(analysis, scoreDetail, completedOrders, perkNotes, promotedStage);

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
