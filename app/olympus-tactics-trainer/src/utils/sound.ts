import { CUSTOM_SOUND_DATA_URIS } from '../data/customSounds';

export type MoveSoundKey = 'move' | 'capture' | 'castle' | 'check';
export type SoundEffect = MoveSoundKey | 'correct' | 'wrong' | 'solved';

let sharedCtx: AudioContext | null = null;
const decodedBuffers = new Map<MoveSoundKey, AudioBuffer>();
const decodingPromises = new Map<MoveSoundKey, Promise<AudioBuffer | null>>();

function getCtx(resume = true): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedCtx = new AC();
    }
    if (resume && sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function dataUriToArrayBuffer(dataUri: string): ArrayBuffer {
  const commaIdx = dataUri.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function ensureDecodedBuffer(key: MoveSoundKey): Promise<AudioBuffer | null> {
  const cached = decodedBuffers.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = decodingPromises.get(key);
  if (pending) return pending;

  const ctx = getCtx(false);
  if (!ctx || typeof ctx.decodeAudioData !== 'function') {
    return Promise.resolve(null);
  }

  const p = (async () => {
    try {
      const ab = dataUriToArrayBuffer(CUSTOM_SOUND_DATA_URIS[key]);
      const decoded = await ctx.decodeAudioData(ab);
      decodedBuffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      decodingPromises.delete(key);
    }
  })();

  decodingPromises.set(key, p);
  return p;
}

export function warmUpMoveSounds(): void {
  if (typeof window === 'undefined') return;
  for (const key of ['move', 'capture', 'castle', 'check'] as const) {
    void ensureDecodedBuffer(key);
  }
}

function playAudioElementFallback(key: MoveSoundKey): void {
  if (typeof Audio === 'undefined') return;
  try {
    const audio = new Audio(CUSTOM_SOUND_DATA_URIS[key]);
    audio.volume = 0.9;
    void audio.play().catch(() => {});
  } catch {
    // Ignore autoplay or environment restrictions
  }
}

function playCustomMoveAudio(key: MoveSoundKey, delaySec = 0, preferHtmlAudio = false): void {
  if (preferHtmlAudio) {
    if (delaySec > 0 && typeof window !== 'undefined') {
      window.setTimeout(() => playAudioElementFallback(key), Math.round(delaySec * 1000));
    } else {
      playAudioElementFallback(key);
    }
    return;
  }

  const ctx = getCtx();
  const cached = decodedBuffers.get(key);

  if (ctx && cached && ctx.state === 'running') {
    try {
      const source = ctx.createBufferSource();
      source.buffer = cached;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.95, ctx.currentTime + delaySec);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(ctx.currentTime + Math.max(0, delaySec));
      return;
    } catch {
      // Fall back to HTMLAudioElement below
    }
  }

  // Trigger decode for subsequent rapid moves while playing immediately via Audio element
  void ensureDecodedBuffer(key);
  if (delaySec > 0 && typeof window !== 'undefined') {
    window.setTimeout(() => playAudioElementFallback(key), Math.round(delaySec * 1000));
  } else {
    playAudioElementFallback(key);
  }
}

export function getMoveSoundEffectFromSan(san: string): MoveSoundKey {
  if (san.includes('+') || san.includes('#')) return 'check';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('x')) return 'capture';
  return 'move';
}

export function getMoveSoundEffectFromMove(
  mv: { flags?: string; captured?: string; san?: string },
  isCheck: boolean
): MoveSoundKey {
  if (isCheck || mv.san?.includes('+') || mv.san?.includes('#')) return 'check';
  if (mv.flags?.includes('k') || mv.flags?.includes('q') || mv.san?.startsWith('O-O')) return 'castle';
  if (mv.captured || mv.flags?.includes('c') || mv.flags?.includes('e') || mv.san?.includes('x')) {
    return 'capture';
  }
  return 'move';
}

export function playChessSound(
  effect: SoundEffect,
  enabled: boolean,
  options?: { delayMs?: number; preferHtmlAudio?: boolean }
): void {
  if (!enabled) return;
  const delaySec = options?.delayMs ? Math.max(0, options.delayMs / 1000) : 0;
  const preferHtmlAudio = Boolean(options?.preferHtmlAudio);

  switch (effect) {
    case 'move':
    case 'capture':
    case 'castle':
    case 'check':
      playCustomMoveAudio(effect, delaySec, preferHtmlAudio);
      break;
    case 'correct': {
      if (preferHtmlAudio) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
      break;
    }
    case 'solved': {
      if (preferHtmlAudio) return;
      const ctx = getCtx();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const now = ctx.currentTime + delaySec + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      });
      break;
    }
    case 'wrong': {
      if (preferHtmlAudio) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(125, now + 0.16);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
      break;
    }
  }
}
