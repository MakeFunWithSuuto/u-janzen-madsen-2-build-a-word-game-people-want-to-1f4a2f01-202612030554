/**
 * Procedural Web Audio synthesizer for TYPEWELD letterpress foley:
 * Crisp mechanical tile clicks, cast-iron press thumps, heat-up chimes,
 * quench steam-and-spark chords, rubber stamp thuds, and gentle error taps.
 */

export class PressAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, duration, type = 'triangle', gainPeak = 0.12, delay = 0, endFreq = null) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTilePick(isInherited) {
    // Crisp metallic brass clack for inherited slugs, warm porcelain click for case tiles
    this.playTone(isInherited ? 620 : 440, 0.055, 'triangle', 0.09, 0, isInherited ? 780 : 520);
  }

  playTileRemove() {
    this.playTone(340, 0.05, 'sine', 0.07, 0, 220);
  }

  playInvalid() {
    this.playTone(170, 0.09, 'sawtooth', 0.07, 0, 125);
    this.playTone(140, 0.11, 'triangle', 0.06, 0.06, 105);
  }

  playPrintWord(mutationId, quenchedCount, orderCount) {
    // Mechanical press thump
    this.playTone(150, 0.14, 'triangle', 0.16, 0, 62);
    // Ascending chord scaled to wordplay excitement
    const chord = mutationId === 'RECAST' || mutationId === 'WELD'
      ? [392, 493.88, 587.33, 783.99]
      : [330, 415.3, 493.88];
    for (let i = 0; i < chord.length; i += 1) {
      this.playTone(chord[i], 0.18, 'triangle', 0.09, 0.04 + i * 0.045);
    }
    if (quenchedCount > 0) {
      // Quench steam-sparkle shimmer
      this.playTone(880, 0.22, 'sine', 0.11, 0.16, 1320);
      this.playTone(1174.66, 0.24, 'triangle', 0.09, 0.22, 1567.98);
    }
    if (orderCount > 0) {
      // Heavy rubber stamp thud + brass bell
      this.playTone(110, 0.16, 'sine', 0.15, 0.24, 58);
      this.playTone(1046.5, 0.26, 'sine', 0.1, 0.28);
    }
  }

  playReroll() {
    for (let i = 0; i < 4; i += 1) {
      this.playTone(280 + i * 75, 0.05, 'triangle', 0.06, i * 0.032);
    }
  }

  playRoundEnd() {
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    for (let i = 0; i < notes.length; i += 1) {
      this.playTone(notes[i], 0.3, 'triangle', 0.1, i * 0.08);
    }
  }
}
