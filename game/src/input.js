/**
 * Unified keyboard and pointer input binding for TYPEWELD:
 * Supports frictionless A–Z typing, Backspace, Enter, Escape, Tab (source toggle),
 * Space (shuffle Type Case), H/? (How to Play), M (mute), and R (restart).
 */

export function bindKeyboardInput(actions) {
  function onKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;

    if (key === 'Escape') {
      event.preventDefault();
      if (actions.isHelpOpen()) {
        actions.closeHelp();
      } else {
        actions.clearDraft();
      }
      return;
    }

    if (key === '?' || (key.toLowerCase() === 'h' && actions.isHelpOpen())) {
      event.preventDefault();
      actions.toggleHelp();
      return;
    }

    if (actions.isHelpOpen()) {
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        actions.closeHelp();
      }
      return;
    }

    if (actions.isRoundEnded()) {
      if (key === 'Enter' || key.toLowerCase() === 'r') {
        event.preventDefault();
        actions.restart();
      }
      return;
    }

    if (key === 'Enter') {
      event.preventDefault();
      actions.submitDraft();
    } else if (key === 'Backspace') {
      event.preventDefault();
      actions.popDraft();
    } else if (key === 'Tab') {
      event.preventDefault();
      actions.toggleSourcePreference();
    } else if (key === ' ') {
      event.preventDefault();
      actions.shuffleCase();
    } else if (/^[a-zA-Z]$/.test(key)) {
      event.preventDefault();
      actions.typeLetter(key.toUpperCase());
    }
  }

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
