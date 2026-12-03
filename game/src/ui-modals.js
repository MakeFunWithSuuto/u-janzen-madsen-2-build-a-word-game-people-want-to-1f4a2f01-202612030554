/**
 * Modal overlays for TYPEWELD:
 * Renders the illustrated How-to-Play plate (with live STONE -> POSTER example)
 * and the End-of-Round Edition Summary ledger with rank seal and mode actions.
 */

import { MODES } from './modes.js';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHowToOverlay(board) {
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
              <span class="mini-slug m-warm">S<small>H2</small></span>
              <span class="mini-slug m-cold">T<small>H1</small></span>
              <span class="mini-slug m-cold">O<small>H1</small></span>
              <span class="mini-slug m-drop">N</span>
              <span class="mini-slug m-cold">E<small>H1</small></span>
              <span class="ex-plus">+</span>
              <span class="mini-slug m-case">P</span>
              <span class="mini-slug m-case">R</span>
            </div>
            <div class="ex-arrow">▼ Keep S,T,O,E (reordered) + Spend P,R from Type Case</div>
            <div class="ex-row">
              <span class="mini-slug m-case">P</span>
              <span class="mini-slug m-warm">O<small>H2</small></span>
              <span class="mini-slug m-hot">S<small>H3</small></span>
              <span class="mini-slug m-warm">T<small>H2</small></span>
              <span class="mini-slug m-warm">E<small>H2</small></span>
              <span class="mini-slug m-case">R</span>
              <span class="ex-badge">RECAST 1.8x · +395 pts</span>
            </div>
          </div>
        </div>

        <div class="howto-pillars">
          <div class="pillar">
            <div class="pillar-num">1</div>
            <h3>Keep &amp; Heat Up</h3>
            <p>Carry <strong>2+ letters</strong> from the Press Bed. Kept letters heat up (<strong>H1 → H4</strong>) to boost multiplier.</p>
          </div>
          <div class="pillar">
            <div class="pillar-num">2</div>
            <h3>Spend &amp; Weld</h3>
            <p>Add <strong>1+ Type Case tiles</strong> to forge a new word — larger reshapes earn up to <strong>1.8x</strong>.</p>
          </div>
          <div class="pillar">
            <div class="pillar-num">3</div>
            <h3>Quench Hot Letters</h3>
            <p>Drop a <strong>Hot (H3/H4)</strong> letter for a <strong>+140/+260 Quench</strong> burst &amp; a <strong>Wild ★</strong>.</p>
          </div>
        </div>

        <div class="howto-controls-bar">
          <span><strong>Play:</strong> Type A–Z or click tiles · <strong>Enter</strong> Print · <strong>Backspace</strong> Undo · <strong>Esc</strong> Clear · <strong>Tab</strong> Bed/Case · <strong>Space</strong> Shuffle</span>
        </div>

        <div class="howto-footer">
          <button class="btn-primary ready howto-play-btn" data-action="close-help" type="button">
            Start Printing (${escapeHtml(MODES[board.modeId].label)})
          </button>
          <span class="howto-mode-note">Switch modes anytime in the top bar: <strong>Proof Run</strong> · <strong>Daily</strong> · <strong>Forge Rush</strong></span>
        </div>
      </div>
    </div>
  `;
}

export function renderEndOverlay(board) {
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
  const bonusNote = bonusTurns > 0 ? ` (+${bonusTurns} bonus turns)` : '';
  const rankMark = summary.rank.minScore > 0 ? ` · ${summary.rank.seal} Rank (${summary.rank.minScore.toLocaleString('en-US')}+)` : '';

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
            <p class="end-sub">Seed word <strong>${escapeHtml(board.seedWord)}</strong> forged across ${summary.wordsPrinted} words${bonusNote}${rankMark}</p>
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
