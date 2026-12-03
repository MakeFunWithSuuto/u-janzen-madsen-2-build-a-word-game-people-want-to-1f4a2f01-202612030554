/**
 * Proof Sheet sidebar renderer for TYPEWELD:
 * Displays the printed word chain ledger, ruled upcoming impressions,
 * live Printer Rank progress bar, and compact round totals.
 */

import { getRankProgress } from './scoring.js';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderProofSheet(board) {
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

  const totalTurns = board.totalTurnsPlayed + board.turnsLeft;
  const futureRows = [];
  for (let t = board.totalTurnsPlayed + 1; t <= totalTurns; t += 1) {
    futureRows.push(`
      <div class="ledger-row future-row" aria-hidden="true">
        <span class="ledger-turn">#${t}</span>
        <span class="ledger-placeholder">${t === board.totalTurnsPlayed + 1 ? 'Next impression…' : '—'}</span>
        <span></span>
        <span class="ledger-pts-empty">·</span>
      </div>
    `);
  }
  const ledgerHtml = `${futureRows.reverse().join('')}${rowsHtml}`;

  const rankProg = getRankProgress(board.score);
  const rankNextText = rankProg.next
    ? `Next ${rankProg.next.seal}: ${rankProg.next.minScore.toLocaleString('en-US')}`
    : 'Top Rank Reached';

  return `
    <aside class="proof-sheet" aria-label="Printed Proof Sheet ledger">
      <div class="proof-head">
        <h2>Proof Sheet</h2>
        <span class="proof-count">${board.totalTurnsPlayed} printed</span>
      </div>
      <div class="proof-ledger">${ledgerHtml}</div>
      <div class="proof-rank-bar" aria-label="Printer rank progress">
        <div class="rank-bar-head">
          <span class="rank-bar-now"><strong style="color:${rankProg.current.color}">${rankProg.current.seal}</strong> ${escapeHtml(rankProg.current.title)}</span>
          <span class="rank-bar-next">${rankNextText}</span>
        </div>
        <div class="rank-bar-track"><div class="rank-bar-fill" style="width:${rankProg.percent}%;background:${rankProg.current.color}"></div></div>
      </div>
      <div class="proof-summary-strip" aria-label="Round totals">
        <span>Quenches <strong>${board.quenchesTotal}</strong></span>
        <span>Orders <strong>${board.ordersCompleted}</strong></span>
        <span>Peak <strong>${board.peakMultiplier}x</strong></span>
      </div>
      <div class="proof-keys">
        <span><strong>Type A–Z</strong> or <strong>Click</strong> · <strong>Enter</strong> Print · <strong>?</strong> Rules</span>
      </div>
    </aside>
  `;
}
