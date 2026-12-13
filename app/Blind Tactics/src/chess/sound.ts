let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playMoveSound(isCapture = false): void {
  if (isCapture) {
    playTone(190, 0.09, 'triangle', 0.11);
    playTone(125, 0.07, 'sine', 0.07, 0.025);
  } else {
    playTone(320, 0.065, 'sine', 0.07);
  }
}

export function playWrongSound(): void {
  playTone(195, 0.13, 'sawtooth', 0.055);
  playTone(145, 0.16, 'sawtooth', 0.05, 0.08);
}

export function playStepCorrectSound(): void {
  playTone(480, 0.09, 'sine', 0.075);
  playTone(620, 0.11, 'sine', 0.07, 0.07);
}

export function playSolvedSound(): void {
  playTone(523.25, 0.14, 'triangle', 0.08, 0);
  playTone(659.25, 0.14, 'triangle', 0.08, 0.09);
  playTone(783.99, 0.24, 'triangle', 0.09, 0.18);
}
