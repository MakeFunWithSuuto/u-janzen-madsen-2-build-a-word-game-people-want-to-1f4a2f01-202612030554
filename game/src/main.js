/**
 * TYPEWELD entry coordinator:
 * Wires the offline lexicon, BoardState session, tactile PressUI,
 * keyboard/mouse input, Web Audio foley, and Canvas particle effects.
 * Loads shots.js dynamically only when ?shot= is requested.
 */

import { PressAudio } from './audio.js';
import { BoardState } from './board-state.js';
import { PressEffects } from './effects.js';
import { bindKeyboardInput } from './input.js';
import { PressUI } from './ui.js';
import { buildLexicon } from './lexicon.js';

async function bootTypeweld() {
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
      ui.setCelebrating(false);
      if (board.addBedSlot(slotId)) {
        audio.playTilePick(true);
        renderAll();
      }
    },
    onPickCase(tileId) {
      ui.setCelebrating(false);
      if (board.addCaseTile(tileId)) {
        audio.playTilePick(false);
        renderAll();
      }
    },
    onPickWildLetter(letter) {
      ui.setCelebrating(false);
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
      if (res.event.ended) {
        audio.playRoundEnd();
        ui.setCelebrating(false);
        effects.clear();
        renderAll();
      } else {
        ui.setCelebrating(true, 1150, renderAll);
        renderAll();
        handlePrintEffects(res.event);
      }
      ui.announce(board.feedback.text);
    },
    onClear() {
      ui.setCelebrating(false);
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
      ui.setCelebrating(false);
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
      ui.setCelebrating(false);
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
      ui.setCelebrating(false);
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
      ui.setCelebrating(false);
      effects.clear();
      board.reset(modeId);
      renderAll();
    },
    onStartMode(modeId) {
      ui.helpOpen = false;
      ui.setCelebrating(false);
      effects.clear();
      board.reset(modeId);
      renderAll();
    },
    onRestart() {
      ui.helpOpen = false;
      ui.setCelebrating(false);
      effects.clear();
      board.reset(board.modeId);
      renderAll();
    },
  });

  bindKeyboardInput({
    isHelpOpen: () => ui.helpOpen,
    closeHelp: () => { ui.helpOpen = false; renderAll(); },
    toggleHelp: () => { ui.helpOpen = !ui.helpOpen; ui.setCelebrating(false); effects.clear(); renderAll(); },
    isRoundEnded: () => board.status === 'ended',
    restart: () => { ui.helpOpen = false; ui.setCelebrating(false); effects.clear(); board.reset(board.modeId); renderAll(); },
    clearDraft: () => { ui.setCelebrating(false); board.clearDraft(); audio.playTileRemove(); renderAll(); },
    popDraft: () => { if (board.popDraft()) { audio.playTileRemove(); renderAll(); } },
    toggleSourcePreference: () => { board.toggleSourcePreference(); renderAll(); },
    shuffleCase: () => { board.shuffleCase(); audio.playTilePick(false); renderAll(); },
    submitDraft: () => ui.handlers.onSubmit(),
    typeLetter: (ch) => {
      ui.setCelebrating(false);
      const res = board.typeLetter(ch);
      if (res.ok) audio.playTilePick(res.source === 'bed');
      else audio.playInvalid();
      renderAll();
      if (!res.ok) ui.triggerShake();
    },
  });

  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || '2026');

  if (shot) {
    const { stageShotScene } = await import('./shots.js');
    const staged = stageShotScene(shot, seed, board, lexicon);
    ui.helpOpen = Boolean(staged.showHelp);
    ui.setCelebrating(Boolean(staged.highlightBurst));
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
    ui.helpOpen = true;
    renderAll();
  }
}

bootTypeweld();
