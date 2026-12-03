/**
 * Complete DOM renderer and interactive UI controller for TYPEWELD:
 * Renders the top press header, 3 active Press Order slips, beveled Press Bed
 * with Heat pip gauges, Composing Stick with live rule/score preview, 8-tile Type Case,
 * Wild letter picker, Proof Sheet ledger, illustrated How-to-Play plate, and End Summary.
 */

import { GAME_TITLE, HEAT_TIERS, LETTER_VALUES, RULES } from './config.js';
import { MODES, RUSH_STAGES } from './modes.js';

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
    this.hidePlaceholder = false;
    this.shakeTimer = null;
    this.bindDelegatedClicks();
  }

  announce(text) {
    if (this.statusEl) this.statusEl.textContent = text;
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
    const tilesHtml = board.currentSlots
      .map((slot) => {
        const picked = bed.has(slot.id);
        const tier = HEAT_TIERS[slot.heat] || HEAT_TIERS[1];
        const quenchTag = slot.heat >= RULES.quenchHeatThreshold && !picked
          ? `<span class="quench-hint" title="Drop next turn to Quench for +${tier.quenchPoints}">Drop +${tier.quenchPoints}</span>`
          : '';
        return `
          <button
            class="slug bed-slug ${heatClass(slot.heat)} ${picked ? 'picked' : ''} ${slot.justHeated ? 'just-heated' : ''}"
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
          <span class="section-note">Keep 2+ letters (any order) to raise Heat 1x→4x · Drop 3x/4x letters to Quench</span>
        </div>
        <div class="press-bed-slots">${tilesHtml}</div>
      </section>
    `;
  }

  renderComposingStick(board, preview) {
    const { analysis, score, ordersHit } = preview;
    const hasDraft = board.draftTokens.length > 0;
    const keptOk = analysis.inheritedCount >= RULES.minInherited;
    const caseOk = analysis.caseCount >= RULES.minCaseUsed;
    const lenOk = analysis.word.length >= RULES.minWordLength;
    const canTrySubmit = keptOk && caseOk && lenOk && board.status === 'playing';

    let stickSlots = '';
    if (!hasDraft) {
      stickSlots = this.hidePlaceholder
        ? '<div class="stick-placeholder" aria-hidden="true">&nbsp;</div>'
        : '<div class="stick-placeholder">Type A–Z or click tiles above & below to weld your next word</div>';
    } else {
      stickSlots = board.draftTokens
        .map((tok, index) => {
          const isBed = tok.source === 'bed';
          const nextHeat = isBed ? Math.min(RULES.maxHeat, tok.heat + 1) : 1;
          const badge = isBed
            ? `<span class="draft-origin bed">Keep ${nextHeat}x</span>`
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

    const multDetail = score.heatMultiplier > 1
      ? `Heat ${score.heatMultiplier}x × ${analysis.mutation.label} ${analysis.mutation.multiplier}x = ${score.combinedMultiplier}x`
      : `${analysis.mutation.label} ${score.combinedMultiplier}x`;

    const mutationBadge = hasDraft && keptOk && caseOk
      ? `<span class="mutation-pill" style="border-color:${analysis.mutation.accent};color:${analysis.mutation.accent}">
           ${multDetail}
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

    return `
      <section class="composing-stick" aria-label="Composing Stick draft area">
        <div class="stick-top-row">
          <div class="rule-checks">
            <span class="rule-chip ${keptOk ? 'ok' : ''}">${keptOk ? '✓' : '○'} Kept ${analysis.inheritedCount}/${RULES.minInherited}+</span>
            <span class="rule-chip ${caseOk ? 'ok' : ''}">${caseOk ? '✓' : '○'} Case ${analysis.caseCount}/${RULES.minCaseUsed}+</span>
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
          <button class="btn-ghost" data-action="toggle-source" type="button" title="Toggle Tab typing priority">
            Type pulls: ${board.preferBedOnType ? 'Bed first' : 'Case first'}
          </button>
        </div>
        <div class="feedback-bar ${feedbackClass}">${escapeHtml(board.feedback.text)}</div>
      </section>
    `;
  }

  renderTypeCase(board) {
    const { tray } = board.getUsedSourceIds();
    const tilesHtml = board.caseTiles
      .map((tile) => {
        const used = tray.has(tile.id);
        const pending = board.pendingWildTileId === tile.id;
        return `
          <button
            class="slug case-slug ${tile.wild ? 'wild-slug' : ''} ${tile.double ? 'double-slug' : ''} ${used ? 'picked' : ''} ${pending ? 'pending-wild' : ''}"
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
          <span class="section-title">Type Case (Spend 1+ tiles)</span>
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

  renderProofSheet(board) {
    const entries = board.ledger.slice().reverse();
    const rowsHtml = entries
      .map((item) => {
        if (item.isSeed) {
          return `
            <div class="ledger-row seed-row">
              <span class="ledger-turn">SEED</span>
              <strong class="ledger-word">${escapeHtml(item.word)}</strong>
              <span class="ledger-tag seed-tag">Start</span>
              <span class="ledger-pts">—</span>
            </div>
          `;
        }
        const mut = item.mutation;
        const extras = [];
        if (item.quenchPoints > 0) extras.push(`Q+${item.quenchPoints}`);
        if (item.orders && item.orders.length > 0) extras.push(`★${item.orders.length}`);
        return `
          <div class="ledger-row">
            <span class="ledger-turn">#${item.turn}</span>
            <strong class="ledger-word">${escapeHtml(item.word)}</strong>
            <span class="ledger-tag" style="color:${mut.accent};border-color:${mut.accent}">${mut.label} ${item.multiplier}x</span>
            <span class="ledger-pts">
              <strong>+${item.points}</strong>
              ${extras.length ? `<em class="ledger-extra">${extras.join(' ')}</em>` : ''}
            </span>
          </div>
        `;
      })
      .join('');

    const hotCount = board.currentSlots.filter((s) => s.heat >= 2).length;
    const moltenCount = board.currentSlots.filter((s) => s.heat >= 3).length;

    return `
      <aside class="proof-sheet" aria-label="Printed Proof Sheet ledger">
        <div class="proof-head">
          <h2>Proof Sheet</h2>
          <span class="proof-count">${board.totalTurnsPlayed} printed</span>
        </div>
        <div class="proof-ledger">${rowsHtml}</div>
        <div class="proof-metrics">
          <div class="pm-item"><span>Heated Slugs</span><strong>${hotCount} (${moltenCount} Hot)</strong></div>
          <div class="pm-item"><span>Quench Bursts</span><strong>${board.quenchesTotal}</strong></div>
          <div class="pm-item"><span>Orders Stamped</span><strong>${board.ordersCompleted}</strong></div>
          <div class="pm-item"><span>Peak Mult</span><strong>${board.peakMultiplier}x</strong></div>
        </div>
        <div class="proof-keys">
          <span><strong>Type A–Z</strong> or <strong>Click</strong> tiles</span>
          <span><strong>Enter</strong> Print · <strong>Esc</strong> Clear · <strong>?</strong> Rules</span>
        </div>
      </aside>
    `;
  }

  renderHowToOverlay(board) {
    return `
      <div class="modal-backdrop howto-backdrop" role="dialog" aria-modal="true" aria-label="How to play TYPEWELD">
        <div class="howto-card">
          <div class="howto-header">
            <div>
              <div class="howto-kicker">ORIGINAL LETTERPRESS WORD GAME</div>
              <h2 class="howto-title">TYPEWELD</h2>
              <p class="howto-tagline">Keep letters to heat them up. Spend fresh type to weld new words. Quench hot letters for explosive bursts.</p>
            </div>
            <div class="howto-example" aria-label="Example move from STONE to POSTER">
              <div class="ex-label">Live Wordplay Example</div>
              <div class="ex-row">
                <span class="mini-slug m-warm">S<small>2x</small></span>
                <span class="mini-slug m-cold">T<small>1x</small></span>
                <span class="mini-slug m-cold">O<small>1x</small></span>
                <span class="mini-slug m-drop">N</span>
                <span class="mini-slug m-cold">E<small>1x</small></span>
                <span class="ex-plus">+</span>
                <span class="mini-slug m-case">P</span>
                <span class="mini-slug m-case">R</span>
              </div>
              <div class="ex-arrow">▼ Keep S,T,O,E (reordered) + Spend P,R from Type Case</div>
              <div class="ex-row">
                <span class="mini-slug m-case">P</span>
                <span class="mini-slug m-warm">O<small>2x</small></span>
                <span class="mini-slug m-hot">S<small>3x</small></span>
                <span class="mini-slug m-warm">T<small>2x</small></span>
                <span class="mini-slug m-warm">E<small>2x</small></span>
                <span class="mini-slug m-case">R</span>
                <span class="ex-badge">RECAST 1.8x · +395 pts</span>
              </div>
            </div>
          </div>

          <div class="howto-pillars">
            <div class="pillar">
              <div class="pillar-num">1</div>
              <h3>Inherit &amp; Heat Up</h3>
              <p>Keep <strong>2+ letters</strong> from the Current Word in any order. Kept letters heat up (<strong>1x → 4x</strong>) to multiply your score.</p>
            </div>
            <div class="pillar">
              <div class="pillar-num">2</div>
              <h3>Forge 5 Mutations</h3>
              <p>Spend <strong>1+ Type Case tiles</strong> (with blue <strong>2x</strong> tiles) for <strong>SWAP</strong>, <strong>GROW</strong>, <strong>TRIM</strong>, <strong>WELD</strong>, or <strong>RECAST (1.8x)</strong>.</p>
            </div>
            <div class="pillar">
              <div class="pillar-num">3</div>
              <h3>Quench &amp; Stamp</h3>
              <p>Drop a <strong>Hot (3x/4x)</strong> letter for a <strong>Quench Burst (+140/+260)</strong> + <strong>Wild ★</strong>. Stamp Orders for bonus turns &amp; Ink.</p>
            </div>
          </div>

          <div class="howto-controls-bar">
            <span><strong>Keyboard:</strong> Type A–Z · Enter Print · Backspace Undo · Esc Clear · Tab Bed/Case · Space Shuffle</span>
            <span><strong>Mouse:</strong> Click Press Bed &amp; Type Case slugs · Press Assist for a live hint</span>
          </div>

          <div class="howto-footer">
            <button class="btn-primary ready howto-play-btn" data-action="close-help" type="button">
              Start Printing (${escapeHtml(MODES[board.modeId].label)})
            </button>
            <button class="btn-secondary" data-action="start-mode" data-mode="daily" type="button">
              Play Daily Edition
            </button>
            <button class="btn-secondary" data-action="start-mode" data-mode="rush" type="button">
              Play Forge Rush Ladder
            </button>
          </div>
        </div>
      </div>
    `;
  }

  renderEndOverlay(board) {
    const summary = board.getSummary();
    const printed = summary.ledger.filter((e) => !e.isSeed);
    const bestTurn = summary.bestWord ? summary.bestWord.turn : -1;
    const renderRow = (e) => {
      const isBest = e.turn === bestTurn;
      return `
        <tr class="${isBest ? 'best-row' : ''}">
          <td>#${e.turn}</td>
          <td class="end-word">${escapeHtml(e.word)}${isBest ? ' <span class="best-badge">BEST</span>' : ''}</td>
          <td><span class="end-mut" style="color:${e.mutation.accent}">${e.mutation.label} ${e.multiplier}x</span></td>
          <td class="end-q">${e.quenchPoints > 0 ? `+${e.quenchPoints}` : '—'}</td>
          <td class="end-pts">+${e.points}</td>
        </tr>
      `;
    };

    const useTwoCols = printed.length > 9;
    const mid = Math.ceil(printed.length / 2);
    const leftRows = (useTwoCols ? printed.slice(0, mid) : printed).map(renderRow).join('');
    const rightRows = useTwoCols ? printed.slice(mid).map(renderRow).join('') : '';

    const bonusTurns = Math.max(0, summary.wordsPrinted - summary.mode.turns);
    const bonusNote = bonusTurns > 0 ? ` (+${bonusTurns} bonus turns from Orders)` : '';

    return `
      <div class="modal-backdrop end-backdrop" role="dialog" aria-modal="true" aria-label="Edition Complete Summary">
        <div class="end-card ${useTwoCols ? 'end-card-wide' : ''}">
          <div class="end-header">
            <div class="rank-seal" style="border-color:${summary.rank.color};color:${summary.rank.color}">
              <span class="seal-grade">${summary.rank.seal}</span>
              <span class="seal-sub">RANK</span>
            </div>
            <div class="end-title-group">
              <div class="end-kicker">${escapeHtml(summary.mode.label)} · ${escapeHtml(summary.modeBadge)}</div>
              <h2 class="end-headline">${escapeHtml(summary.rank.title)}</h2>
              <p class="end-sub">Seed word <strong>${escapeHtml(board.seedWord)}</strong> forged across ${summary.wordsPrinted} words${bonusNote} · Best score ${summary.bestScore.toLocaleString('en-US')}</p>
            </div>
            <div class="end-total-box">
              <span>FINAL SCORE</span>
              <strong>${summary.score.toLocaleString('en-US')}</strong>
            </div>
          </div>

          <div class="end-stats-row">
            <div class="end-stat"><span>Best Word</span><strong>${summary.bestWord ? `${summary.bestWord.word} (+${summary.bestWord.points})` : '—'}</strong></div>
            <div class="end-stat"><span>Avg / Word</span><strong>${summary.avgScore} pts</strong></div>
            <div class="end-stat"><span>Quench Bursts</span><strong>${summary.quenchesTotal}</strong></div>
            <div class="end-stat"><span>Orders Stamped</span><strong>${summary.ordersCompleted}</strong></div>
            <div class="end-stat"><span>Recasts</span><strong>${summary.recastsTotal}</strong></div>
          </div>

          <div class="end-ledger-grid ${useTwoCols ? 'two-cols' : ''}">
            <div class="end-ledger-wrap">
              <table class="end-table">
                <thead>
                  <tr><th>#</th><th>Word</th><th>Mutation</th><th>Quench</th><th>Pts</th></tr>
                </thead>
                <tbody>${leftRows}</tbody>
              </table>
            </div>
            ${useTwoCols ? `
            <div class="end-ledger-wrap">
              <table class="end-table">
                <thead>
                  <tr><th>#</th><th>Word</th><th>Mutation</th><th>Quench</th><th>Pts</th></tr>
                </thead>
                <tbody>${rightRows}</tbody>
              </table>
            </div>` : ''}
          </div>

          <div class="end-footer">
            <button class="btn-primary ready" data-action="restart" type="button">Print New Edition (Enter)</button>
            <button class="btn-secondary" data-action="start-mode" data-mode="daily" type="button">Daily Edition</button>
            <button class="btn-secondary" data-action="start-mode" data-mode="rush" type="button">Forge Rush</button>
            <button class="btn-ghost" data-action="open-help" type="button">How to play</button>
          </div>
        </div>
      </div>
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
          ${this.renderProofSheet(board)}
        </main>
        ${this.helpOpen ? this.renderHowToOverlay(board) : ''}
        ${!this.helpOpen && board.status === 'ended' ? this.renderEndOverlay(board) : ''}
      </div>
    `;
  }
}
