/**
 * TYPEWELD entry coordinator:
 * Wires the offline lexicon, BoardState session, tactile PressUI,
 * keyboard/mouse input, Web Audio foley, Canvas particle effects,
 * and deterministic ?shot= staging for screenshot capture.
 */

import { PressAudio } from './audio.js';
import { BoardState } from './board-state.js';
import { PressEffects } from './effects.js';
import { bindKeyboardInput } from './input.js';
import { stageShotScene } from './shots.js';
import { PressUI } from './ui.js';
import { buildLexicon } from './lexicon.js';

function bootTypeweld() {
  const rootEl = document.getElementById('app');
  const statusEl = document.getElementById('status');
  const fxCanvas = document.getElementById('fx-canvas');

  const lexicon = buildLexicon();
  const board = new BoardState(lexicon);
  const audio = new PressAudio();
  const effects = new PressEffects(fxCanvas);

  const renderAll = () => {
    ui.render(board, audio.muted);
  };

  const handlePrintEffects = (event) => {
    const center = ui.getPressBedCenter();
    const d = event.scoreDetail;
    const accent = d.quenchPoints > 0 ? '#EA6B2C' : event.mutation.accent;
    effects.spawnBurst(center.x, center.y, accent, d.quenchPoints > 0 ? 34 : 20, d.quenchPoints > 0 ? 1.25 : 0.95);
    const subParts = [`${event.mutation.label} ${d.combinedMultiplier}x`];
    if (d.quenchPoints > 0) subParts.push(`QUENCH +${d.quenchPoints}`);
    if (event.completedOrders.length > 0) subParts.push('ORDER APPROVED');
    effects.spawnCallout(center.x, center.y - 10, `${event.word}  +${d.totalPoints}`, subParts.join(' · '), accent);
  };

  const ui = new PressUI(rootEl, statusEl, {
    onPickBed(slotId) {
      if (board.addBedSlot(slotId)) {
        audio.playTilePick(true);
        renderAll();
      }
    },
    onPickCase(tileId) {
      if (board.addCaseTile(tileId)) {
        audio.playTilePick(false);
        renderAll();
      }
    },
    onPickWildLetter(letter) {
      if (board.pendingWildTileId !== null && board.addCaseTile(board.pendingWildTileId, letter)) {
        audio.playTilePick(false);
        renderAll();
      }
    },
    onRemoveDraft(index) {
      if (board.removeDraftAt(index)) {
        audio.playTileRemove();
        renderAll();
      }
    },
    onSubmit() {
      const res = board.submitDraft();
      if (!res.ok) {
        audio.playInvalid();
        renderAll();
        ui.triggerShake();
        ui.announce(res.reason);
        return;
      }
      audio.playPrintWord(
        res.event.mutation.id,
        res.event.scoreDetail.quenchedCount,
        res.event.completedOrders.length,
      );
      if (res.event.ended) audio.playRoundEnd();
      renderAll();
      // The final word's burst would sit under the end-of-round ledger, so the ledger alone celebrates it
      if (res.event.ended) effects.clear();
      else handlePrintEffects(res.event);
      ui.announce(board.feedback.text);
    },
    onClear() {
      board.clearDraft();
      audio.playTileRemove();
      renderAll();
    },
    onUndo() {
      if (board.popDraft()) {
        audio.playTileRemove();
        renderAll();
      }
    },
    onReroll() {
      if (board.rerollCase()) {
        audio.playReroll();
        renderAll();
      } else {
        audio.playInvalid();
        renderAll();
      }
    },
    onShuffle() {
      board.shuffleCase();
      audio.playTilePick(false);
      renderAll();
    },
    onHint() {
      const hint = board.applyHint();
      if (hint) audio.playTilePick(true);
      else audio.playInvalid();
      renderAll();
    },
    onToggleSource() {
      board.toggleSourcePreference();
      renderAll();
    },
    onOpenHelp() {
      ui.helpOpen = true;
      effects.clear();
      renderAll();
    },
    onCloseHelp() {
      ui.helpOpen = false;
      renderAll();
    },
    onToggleMute() {
      audio.toggleMute();
      renderAll();
    },
    onMode(modeId) {
      ui.helpOpen = false;
      effects.clear();
      board.reset(modeId);
      renderAll();
    },
    onStartMode(modeId) {
      ui.helpOpen = false;
      effects.clear();
      board.reset(modeId);
      renderAll();
    },
    onRestart() {
      ui.helpOpen = false;
      effects.clear();
      board.reset(board.modeId);
      renderAll();
    },
  });

  bindKeyboardInput({
    isHelpOpen: () => ui.helpOpen,
    closeHelp: () => { ui.helpOpen = false; renderAll(); },
    toggleHelp: () => { ui.helpOpen = !ui.helpOpen; effects.clear(); renderAll(); },
    isRoundEnded: () => board.status === 'ended',
    restart: () => { ui.helpOpen = false; effects.clear(); board.reset(board.modeId); renderAll(); },
    clearDraft: () => { board.clearDraft(); audio.playTileRemove(); renderAll(); },
    popDraft: () => { if (board.popDraft()) { audio.playTileRemove(); renderAll(); } },
    toggleSourcePreference: () => { board.toggleSourcePreference(); renderAll(); },
    shuffleCase: () => { board.shuffleCase(); audio.playTilePick(false); renderAll(); },
    submitDraft: () => ui.handlers.onSubmit(),
    typeLetter: (ch) => {
      const res = board.typeLetter(ch);
      if (res.ok) audio.playTilePick(res.source === 'bed');
      else audio.playInvalid();
      renderAll();
      if (!res.ok) ui.triggerShake();
    },
  });

  // Check for deterministic screenshot query (?shot=howto|play|combo|end&seed=...)
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || '2026');

  if (shot) {
    const staged = stageShotScene(shot, seed, board, lexicon);
    ui.helpOpen = Boolean(staged.showHelp);
    ui.hidePlaceholder = Boolean(staged.highlightBurst);
    renderAll();
    if (staged.highlightBurst) {
      const center = ui.getStickCenter();
      effects.stageFrozenBurst(
        center.x,
        center.y + 12,
        staged.highlightBurst.title,
        staged.highlightBurst.subtitle,
        staged.highlightBurst.color,
        seed,
      );
    }
    document.documentElement.dataset.shotReady = shot;
  } else {
    // Normal player launch: open with the crisp How-to-Play plate over the live press desk
    ui.helpOpen = true;
    renderAll();
  }
}

bootTypeweld();
