// Synthesized Web Audio API micro-sound effects for the Live Courier Route game.
// AudioContext is created lazily on explicit user interaction to respect browser autoplay policies.

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0,
  slideToFreq?: number
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideToFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideToFreq), now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const routeGameAudio = {
  laneSwitch(muted: boolean) {
    if (muted) return;
    playTone(390, 0.06, 'triangle', 0.045, 0, 520);
  },
  collectCoin(muted: boolean, combo = 1) {
    if (muted) return;
    const pitchBoost = Math.min(260, (combo - 1) * 38);
    playTone(620 + pitchBoost, 0.09, 'sine', 0.07, 0, 880 + pitchBoost);
    playTone(930 + pitchBoost, 0.12, 'triangle', 0.055, 0.045);
  },
  collectBoost(muted: boolean) {
    if (muted) return;
    playTone(420, 0.14, 'sawtooth', 0.05, 0, 860);
    playTone(860, 0.16, 'sine', 0.06, 0.07, 1180);
  },
  checkpoint(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.11, 'triangle', 0.065, 0);
    playTone(659.25, 0.11, 'triangle', 0.065, 0.07);
    playTone(783.99, 0.16, 'sine', 0.07, 0.14);
  },
  hitHazard(muted: boolean) {
    if (muted) return;
    playTone(190, 0.18, 'sawtooth', 0.085, 0, 75);
  },
  victory(muted: boolean) {
    if (muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.18, 'triangle', 0.07, idx * 0.08);
    });
  },
  gameOver(muted: boolean) {
    if (muted) return;
    playTone(320, 0.18, 'triangle', 0.07, 0, 220);
    playTone(210, 0.28, 'sawtooth', 0.06, 0.16, 110);
  },
  policeSiren(muted: boolean) {
    if (muted) return;
    playTone(660, 0.14, 'triangle', 0.065, 0, 880);
    playTone(880, 0.14, 'triangle', 0.065, 0.14, 620);
    playTone(660, 0.14, 'triangle', 0.055, 0.28, 880);
  },
  redLightViolation(muted: boolean) {
    if (muted) return;
    playTone(280, 0.12, 'square', 0.05, 0);
    playTone(220, 0.16, 'square', 0.055, 0.11);
  },
  speedFlash(muted: boolean) {
    if (muted) return;
    playTone(1180, 0.055, 'sine', 0.06, 0, 1480);
    playTone(760, 0.08, 'triangle', 0.045, 0.05);
  },
  nearMiss(muted: boolean) {
    if (muted) return;
    playTone(540, 0.07, 'sine', 0.045, 0, 740);
  },
  safeStop(muted: boolean) {
    if (muted) return;
    playTone(520, 0.09, 'sine', 0.05, 0);
    playTone(720, 0.11, 'sine', 0.05, 0.07);
  },
};
