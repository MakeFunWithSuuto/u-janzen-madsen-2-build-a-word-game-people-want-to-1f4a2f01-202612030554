/**
 * Interactive Press Desk renderer and click controller for TYPEWELD:
 * Renders the top press header, 3 active Press Order slips, beveled Press Bed
 * with Heat pip gauges, Composing Stick with live rule/score preview, and 8-tile Type Case.
 * Delegates Proof Sheet and modal overlays to ui-proof-sheet.js and ui-modals.js.
 */

import { GAME_TITLE, HEAT_TIERS, LETTER_VALUES, RULES } from './config.js';
import { MODES, RUSH_STAGES } from './modes.js';
import { renderEndOverlay, renderHowToOverlay } from './ui-modals.js';
import { renderProofSheet } from './ui-proof-sheet.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function heatClass(heat) {
  if (heat >= 4) return 'heat-4';
  if (heat === 3) return 'heat-3';
  if (heat === 2) return 'heat-2';
  return 'heat-1';
}

function renderHeatPips(heat) {
  let html = '<span class="heat-pips" aria-hidden="true">';
  for (let i = 1; i <= RULES.maxHeat; i += 1) {
    html += `<span class="pip ${i <= heat ? `on ${heatClass(heat)}` : ''}"></span>`;
  }
  html += '</span>';
  return html;
}

export class PressUI {
  constructor(rootEl, statusEl, handlers) {
    this.root = rootEl;
    this.statusEl = statusEl;
    this.handlers = handlers;
    this.helpOpen = false;
    this.celebrating = false;
    this.celebrateTimer = null;
    this.shakeTimer = null;
    this.bindDelegatedClicks();
  }

  announce(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  setCelebrating(active, autoClearMs = 0, onClear = null) {
    clearTimeout(this.celebrateTimer);
    this.celebrating = Boolean(active);
    if (active && autoClearMs > 0) {
      this.celebrateTimer = setTimeout(() => {
        this.celebrating = false;
        if (onClear) onClear();
      }, autoClearMs);
    }
  }

  triggerShake() {
    const stick = this.root.querySelector('.composing-stick');
    if (!stick) return;
    stick.classList.remove('shake');
    void stick.offsetWidth;
    stick.classList.add('shake');
    clearTimeout(this.shakeTimer);
    this.shakeTimer = setTimeout(() => stick.classList.remove('shake'), 360);
  }

  getPressBedCenter() {
    const bed = this.root.querySelector('.press-bed-slots') || this.root;
    const rect = bed.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  getStickCenter() {
    const stick = this.root.querySelector('.stick-rail') || this.root;
    const rect = stick.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  bindDelegatedClicks() {
    this.root.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'pick-bed') this.handlers.onPickBed(Number(btn.dataset.id));
      else if (action === 'pick-case') this.handlers.onPickCase(Number(btn.dataset.id));
      else if (action === 'pick-wild-letter') this.handlers.onPickWildLetter(btn.dataset.letter);
      else if (action === 'remove-draft') this.handlers.onRemoveDraft(Number(btn.dataset.index));
      else if (action === 'submit') this.handlers.onSubmit();
      else if (action === 'clear') this.handlers.onClear();
      else if (action === 'undo') this.handlers.onUndo();
      else if (action === 'reroll') this.handlers.onReroll();
      else if (action === 'shuffle') this.handlers.onShuffle();
      else if (action === 'hint') this.handlers.onHint();
      else if (action === 'toggle-source') this.handlers.onToggleSource();
      else if (action === 'open-help') this.handlers.onOpenHelp();
      else if (action === 'close-help') this.handlers.onCloseHelp();
      else if (action === 'toggle-mute') this.handlers.onToggleMute();
      else if (action === 'mode') this.handlers.onMode(btn.dataset.mode);
      else if (action === 'restart') this.handlers.onRestart();
      else if (action === 'start-mode') this.handlers.onStartMode(btn.dataset.mode);
    });
  }

  renderHeader(board, muted) {
    const modeButtons = Object.values(MODES)
      .map(
        (m) => `
        <button class="mode-btn ${board.modeId === m.id ? 'active' : ''}" data-action="mode" data-mode="${m.id}" type="button">
          ${escapeHtml(m.shortLabel)}
        </button>`,
      )
      .join('');

    let turnLabel = `Turns left`;
    let turnValue = `${board.turnsLeft}`;
    let rushChip = '';
    if (board.modeId === 'rush') {
      const stage = RUSH_STAGES[Math.min(board.rushStageIndex, RUSH_STAGES.length - 1)];
      rushChip = `<div class="stat-pill rush-pill"><span class="stat-label">${escapeHtml(stage.name)}</span><strong class="stat-val">${board.score} / ${stage.target}</strong></div>`;
    } else {
      turnLabel = `Turn`;
      turnValue = `${Math.min(board.turn, board.totalTurnsPlayed + board.turnsLeft)} / ${board.totalTurnsPlayed + board.turnsLeft}`;
    }

    return `
      <header class="press-header">
        <div class="brand-block">
          <div class="brand-mark" aria-hidden="true">TW</div>
          <div>
            <h1 class="brand-title">${GAME_TITLE}</h1>
            <p class="brand-sub">${escapeHtml(board.modeBadge)} · Letterpress Word Chain</p>
          </div>
        </div>
        <nav class="mode-tabs" aria-label="Game modes">${modeButtons}</nav>
        <div class="header-stats">
          ${rushChip}
          <div class="stat-pill">
            <span class="stat-label">${turnLabel}</span>
            <strong class="stat-val">${turnValue}</strong>
          </div>
          <div class="stat-pill score-pill">
            <span class="stat-label">Score</span>
            <strong class="stat-val">${board.score.toLocaleString('en-US')}</strong>
          </div>
          <div class="stat-pill ink-pill">
            <span class="stat-label">Ink</span>
            <strong class="stat-val">${board.inkTokens}</strong>
          </div>
        </div>
        <div class="header-tools">
          <button class="tool-btn" data-action="open-help" type="button" title="How to play (?)">How to play</button>
          <button class="tool-btn icon-only" data-action="toggle-mute" type="button" aria-label="Toggle sound">${muted ? 'Sound off' : 'Sound on'}</button>
          <button class="tool-btn" data-action="restart" type="button" title="New round">New</button>
        </div>
      </header>
    `;
  }

  renderOrders(board, previewOrdersHit) {
    const hitIds = new Set(previewOrdersHit.map((o) => o.id));
    return `
      <section class="orders-strip" aria-label="Active Press Orders">
        <div class="strip-label">Press Orders</div>
        <div class="orders-grid">
          ${board.activeOrders
            .map((ord) => {
              const ready = hitIds.has(ord.id);
              return `
                <article class="order-slip ${ready ? 'order-ready' : ''}">
                  <div class="order-top">
                    <strong class="order-title">${escapeHtml(ord.title)}</strong>
                    <span class="order-reward">+${ord.rewardPoints} · ${escapeHtml(ord.rewardPerk)}</span>
                  </div>
                  <p class="order-req">${escapeHtml(ord.requirement)}</p>
                  ${ready ? '<span class="ready-stamp">READY</span>' : ''}
                </article>
              `;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  renderPressBed(board) {
    const { bed } = board.getUsedSourceIds();
    const firstTurnIdle = board.totalTurnsPlayed === 0 && board.draftTokens.length === 0;
    const tilesHtml = board.currentSlots
      .map((slot, idx) => {
        const picked = bed.has(slot.id);
        const tier = HEAT_TIERS[slot.heat] || HEAT_TIERS[1];
        const quenchTag = slot.heat >= RULES.quenchHeatThreshold && !picked
          ? `<span class="quench-hint" title="Drop next turn to Quench for +${tier.quenchPoints}">Drop +${tier.quenchPoints}</span>`
          : '';
        const guideClass = firstTurnIdle && idx === 0 ? 'first-turn-guide' : '';
        return `
          <button
            class="slug bed-slug ${heatClass(slot.heat)} ${picked ? 'picked' : ''} ${slot.justHeated ? 'just-heated' : ''} ${guideClass}"
            data-action="pick-bed"
            data-id="${slot.id}"
            type="button"
            aria-label="Inherit ${slot.letter}, heat ${tier.name}"
          >
            <span class="slug-heat-tag">${tier.badge}</span>
            <span class="slug-letter">${slot.letter}</span>
            <span class="slug-pts">${LETTER_VALUES[slot.letter] || 15}</span>
            ${renderHeatPips(slot.heat)}
            ${quenchTag}
          </button>
        `;
      })
      .join('');

    return `
      <section class="press-bed" aria-label="Current word on Press Bed">
        <div class="section-head">
          <span class="section-title">Current Word on Press Bed</span>
          <span class="section-note">Keep 2+ to heat (H1→H4) · Drop H3/H4 to Quench</span>
        </div>
        <div class="press-bed-slots">${tilesHtml}</div>
      </section>
    `;
  }

  renderComposingStick(board, preview) {
    const { analysis, score, ordersHit } = preview;
    const hasDraft = board.draftTokens.length > 0;
    const isBursting = this.celebrating && !hasDraft;
    const keptOk = analysis.inheritedCount >= RULES.minInherited;
    const caseOk = analysis.caseCount >= RULES.minCaseUsed;
    const lenOk = analysis.word.length >= RULES.minWordLength;
    const canTrySubmit = keptOk && caseOk && lenOk && board.status === 'playing';

    let stickSlots = '';
    if (!hasDraft) {
      stickSlots = isBursting
        ? '<div class="stick-placeholder" aria-hidden="true">&nbsp;</div>'
        : '<div class="stick-placeholder">Type A–Z or click tiles above & below to weld your next word</div>';
    } else {
      stickSlots = board.draftTokens
        .map((tok, index) => {
          const isBed = tok.source === 'bed';
          const prevHeat = isBed ? tok.heat : 0;
          const nextHeat = isBed ? Math.min(RULES.maxHeat, prevHeat + 1) : 1;
          const heatLabel = prevHeat >= RULES.maxHeat ? `H${RULES.maxHeat} MAX` : `H${prevHeat}→H${nextHeat}`;
          const badge = isBed
            ? `<span class="draft-origin bed">${heatLabel}</span>`
            : tok.wild
              ? '<span class="draft-origin wild">Wild ★</span>'
              : tok.double
                ? '<span class="draft-origin dbl">Case 2x</span>'
                : '<span class="draft-origin case">Case</span>';
          return `
            <button
              class="slug draft-slug ${isBed ? 'from-bed' : 'from-case'} ${tok.wild ? 'is-wild' : ''}"
              data-action="remove-draft"
              data-index="${index}"
              type="button"
              title="Click to return letter"
            >
              ${badge}
              <span class="slug-letter">${tok.letter}</span>
            </button>
          `;
        })
        .join('');
    }

    const multTitle = score.heatMultiplier > 1
      ? `Heat ${score.heatMultiplier}x × ${analysis.mutation.label} ${analysis.mutation.multiplier}x = ${score.combinedMultiplier}x`
      : `${analysis.mutation.label} ${score.combinedMultiplier}x`;

    const mutationBadge = hasDraft && keptOk && caseOk
      ? `<span class="mutation-pill" title="${multTitle}" style="border-color:${analysis.mutation.accent};color:${analysis.mutation.accent}">
           ${analysis.mutation.label} ${score.combinedMultiplier}x
         </span>`
      : '';

    const quenchBadge = hasDraft && analysis.quenchedSlots.length > 0
      ? `<span class="quench-pill">QUENCH +${score.quenchPoints} &amp; Wild ★</span>`
      : '';

    const estBadge = hasDraft && keptOk && caseOk && lenOk
      ? `<span class="est-pill">Est. +${score.totalPoints} pts${ordersHit.length > 0 ? ` (${ordersHit.length} Order${ordersHit.length > 1 ? 's' : ''})` : ''}</span>`
      : '';

    const feedbackClass = board.feedback.kind === 'error'
      ? 'fb-error'
      : board.feedback.kind === 'success'
        ? 'fb-success'
        : board.feedback.kind === 'warn'
          ? 'fb-warn'
          : 'fb-info';

    let ruleChipsHtml = '';
    if (isBursting) {
      ruleChipsHtml = `<span class="celebration-pill">Impression #${board.totalTurnsPlayed} stamped</span>`;
    } else if (!(hasDraft && keptOk && caseOk)) {
      ruleChipsHtml = `<span class="rule-chip ${keptOk ? 'ok' : ''}">${keptOk ? '✓' : '○'} Kept ${analysis.inheritedCount}/${RULES.minInherited}+</span>
         <span class="rule-chip ${caseOk ? 'ok' : ''}">${caseOk ? '✓' : '○'} Case ${analysis.caseCount}/${RULES.minCaseUsed}+</span>`;
    }

    return `
      <section class="composing-stick" aria-label="Composing Stick draft area">
        <div class="stick-top-row">
          <div class="rule-checks">
            ${ruleChipsHtml}
            ${mutationBadge}
            ${quenchBadge}
            ${estBadge}
          </div>
        </div>
        <div class="stick-rail">${stickSlots}</div>
        <div class="stick-actions">
          <button class="btn-primary ${canTrySubmit ? 'ready' : ''}" data-action="submit" type="button">
            Print word (Enter)
          </button>
          <button class="btn-ghost" data-action="undo" type="button">Undo</button>
          <button class="btn-ghost" data-action="clear" type="button">Clear (Esc)</button>
          <button class="btn-subtle" data-action="toggle-source" type="button" title="Toggle Tab typing priority">
            Typing: ${board.preferBedOnType ? 'Bed → Case' : 'Case → Bed'}
          </button>
        </div>
        <div class="feedback-bar ${feedbackClass}">${escapeHtml(board.feedback.bar || board.feedback.text)}</div>
      </section>
    `;
  }

  renderTypeCase(board) {
    const { tray } = board.getUsedSourceIds();
    const firstTurnIdle = board.totalTurnsPlayed === 0 && board.draftTokens.length === 0;
    const tilesHtml = board.caseTiles
      .map((tile, idx) => {
        const used = tray.has(tile.id);
        const pending = board.pendingWildTileId === tile.id;
        const guideClass = firstTurnIdle && idx === 0 ? 'first-turn-guide' : '';
        return `
          <button
            class="slug case-slug ${tile.wild ? 'wild-slug' : ''} ${tile.double ? 'double-slug' : ''} ${used ? 'picked' : ''} ${pending ? 'pending-wild' : ''} ${guideClass}"
            data-action="pick-case"
            data-id="${tile.id}"
            type="button"
            aria-label="${tile.wild ? 'Brass Wild tile' : `Case tile ${tile.letter}, ${tile.value} points`}"
          >
            ${tile.wild ? '<span class="slug-badge wild-b">WILD</span>' : tile.double ? '<span class="slug-badge dbl-b">2x</span>' : ''}
            <span class="slug-letter">${tile.wild ? '★' : tile.letter}</span>
            <span class="slug-pts">${tile.value}</span>
          </button>
        `;
      })
      .join('');

    const wildPicker = board.pendingWildTileId !== null
      ? `
        <div class="wild-picker" role="dialog" aria-label="Choose letter for Brass Wild">
          <span class="wild-picker-title">Choose letter for Brass Wild ★ (or press A–Z):</span>
          <div class="wild-letters">
            ${ALPHABET.map((l) => `<button class="wild-key" data-action="pick-wild-letter" data-letter="${l}" type="button">${l}</button>`).join('')}
          </div>
        </div>
      `
      : '';

    return `
      <section class="type-case" aria-label="8-tile Type Case">
        <div class="section-head">
          <span class="section-title">Type Case · Spend 1+</span>
          <div class="case-controls">
            <button class="btn-case" data-action="reroll" type="button" ${board.inkTokens <= 0 ? 'disabled' : ''}>
              Reroll case (-1 Ink)
            </button>
            <button class="btn-case" data-action="shuffle" type="button">Shuffle (Space)</button>
            <button class="btn-case assist-btn" data-action="hint" type="button">Press assist</button>
          </div>
        </div>
        <div class="case-grid">${tilesHtml}</div>
        ${wildPicker}
      </section>
    `;
  }

  render(board, muted) {
    const preview = board.getLivePreview();
    this.root.innerHTML = `
      <div class="press-shell">
        ${this.renderHeader(board, muted)}
        <main class="press-main">
          <div class="press-workspace">
            ${this.renderOrders(board, preview.ordersHit)}
            ${this.renderPressBed(board)}
            ${this.renderComposingStick(board, preview)}
            ${this.renderTypeCase(board)}
          </div>
          ${renderProofSheet(board)}
        </main>
        ${this.helpOpen ? renderHowToOverlay(board) : ''}
        ${!this.helpOpen && board.status === 'ended' ? renderEndOverlay(board) : ''}
      </div>
    `;
  }
}
