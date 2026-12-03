/**
 * Concise player feedback and accessible announcement formatter for TYPEWELD:
 * Keeps the on-screen feedback bar calm and single-line while preserving rich
 * screen-reader announcements for printed words, Quench bursts, and Press Orders.
 */

export function formatInitialFeedback(seedWord) {
  return {
    kind: 'info',
    text: `Keep 2+ letters from ${seedWord} and spend 1+ Type Case tile to forge your first word.`,
  };
}

export function formatSourcePreferenceFeedback(preferBedOnType) {
  return {
    kind: 'info',
    text: preferBedOnType
      ? 'Typing pulls Press Bed letters first (Tab to switch).'
      : 'Typing pulls Type Case tiles first (Tab to switch).',
  };
}

export function formatRerollFeedback(inkTokens) {
  return {
    kind: 'info',
    text: `Fresh 8-tile Type Case dealt (${inkTokens} Ink left).`,
  };
}

export function formatHintFeedback(hint) {
  return {
    kind: 'info',
    text: `Press Assist drafted "${hint.word}" (${hint.analysis.mutation.label}, est. +${hint.score.totalPoints} pts).`,
  };
}

export function formatPrintFeedback(analysis, scoreDetail, completedOrders, perkNotes, promotedStage) {
  const parts = [
    `Printed ${analysis.word} · ${analysis.mutation.label} (${scoreDetail.combinedMultiplier}x) → +${scoreDetail.totalPoints} pts`,
  ];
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

  return {
    kind: 'success',
    text: parts.join(' — '),
    bar: `${barLead} · Keep 2+ letters from ${analysis.word} for your next word.`,
  };
}
