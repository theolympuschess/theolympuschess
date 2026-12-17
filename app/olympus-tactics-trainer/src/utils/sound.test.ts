import test from 'node:test';
import assert from 'node:assert/strict';
import { getMoveSoundEffectFromMove, getMoveSoundEffectFromSan, playChessSound } from './sound';

test('getMoveSoundEffectFromSan classifies check, checkmate, castle, capture, and normal moves', () => {
  assert.equal(getMoveSoundEffectFromSan('Qh5+'), 'check');
  assert.equal(getMoveSoundEffectFromSan('Qh7#'), 'check');
  assert.equal(getMoveSoundEffectFromSan('Qxf7#'), 'check');
  assert.equal(getMoveSoundEffectFromSan('Qxf7+'), 'check');
  assert.equal(getMoveSoundEffectFromSan('O-O'), 'castle');
  assert.equal(getMoveSoundEffectFromSan('O-O-O'), 'castle');
  assert.equal(getMoveSoundEffectFromSan('Nxe5'), 'capture');
  assert.equal(getMoveSoundEffectFromSan('exd5'), 'capture');
  assert.equal(getMoveSoundEffectFromSan('Nf3'), 'move');
  assert.equal(getMoveSoundEffectFromSan('e8=Q'), 'move');
});

test('getMoveSoundEffectFromMove prioritizes check > castle > capture > move', () => {
  assert.equal(getMoveSoundEffectFromMove({ flags: 'k', san: 'O-O+' }, true), 'check');
  assert.equal(getMoveSoundEffectFromMove({ flags: 'c', captured: 'p', san: 'Qxf7+' }, true), 'check');
  assert.equal(getMoveSoundEffectFromMove({ flags: 'k', san: 'O-O' }, false), 'castle');
  assert.equal(getMoveSoundEffectFromMove({ flags: 'q', san: 'O-O-O' }, false), 'castle');
  assert.equal(getMoveSoundEffectFromMove({ flags: 'e', captured: 'p', san: 'exd6' }, false), 'capture');
  assert.equal(getMoveSoundEffectFromMove({ flags: 'n', san: 'Nf3' }, false), 'move');
});

test('playChessSound with preferHtmlAudio never touches Web Audio API and plays MP3s via Audio', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevAudio = (globalThis as Record<string, unknown>).Audio;
  let audioCtxCalls = 0;
  let oscCalls = 0;
  const playedUris: string[] = [];

  (globalThis as Record<string, unknown>).window = {
    AudioContext: function MockAudioContext() {
      audioCtxCalls += 1;
      return {
        state: 'running',
        currentTime: 0,
        destination: {},
        createOscillator: () => {
          oscCalls += 1;
          return {
            type: 'sine',
            frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
            connect() {},
            start() {},
            stop() {},
          };
        },
        createGain: () => ({
          gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
        }),
        createBiquadFilter: () => ({
          type: 'lowpass',
          frequency: { setValueAtTime() {} },
          connect() {},
        }),
      };
    },
    setTimeout: globalThis.setTimeout,
  };

  (globalThis as Record<string, unknown>).Audio = function MockAudio(src: string) {
    return {
      volume: 1,
      play: () => {
        playedUris.push(src);
        return Promise.resolve();
      },
    };
  };

  try {
    playChessSound('move', true, { preferHtmlAudio: true });
    playChessSound('capture', true, { preferHtmlAudio: true });
    playChessSound('castle', true, { preferHtmlAudio: true });
    playChessSound('check', true, { preferHtmlAudio: true });
    playChessSound('solved', true, { preferHtmlAudio: true });
    playChessSound('wrong', true, { preferHtmlAudio: true });
    playChessSound('correct', true, { preferHtmlAudio: true });

    assert.equal(audioCtxCalls, 0);
    assert.equal(oscCalls, 0);
    assert.equal(playedUris.length, 4);
    assert.ok(playedUris.every((u) => u.startsWith('data:audio/mpeg;base64,')));

    // Without preferHtmlAudio (Puzzle Rush path), solved & wrong still synthesize via Web Audio API
    playChessSound('solved', true);
    playChessSound('wrong', true);
    assert.ok(audioCtxCalls >= 1);
    assert.equal(oscCalls, 4); // 3 notes for solved + 1 for wrong
  } finally {
    if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWindow;
    if (prevAudio === undefined) delete (globalThis as Record<string, unknown>).Audio;
    else (globalThis as Record<string, unknown>).Audio = prevAudio;
  }
});
