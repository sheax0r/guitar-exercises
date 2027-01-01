import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { tick } from 'svelte';
import { render, fireEvent } from '@testing-library/svelte';

// Play the Shape and CAGED Shapes by mic: how a finished shape moves on.
let play: (midi: number) => void;
let tuner: (r: { note: string; cents: number } | null) => void;
vi.mock('../audio/pitch', () => ({
  startPitchListener: (onNote: typeof play, opts: { onTuner: typeof tuner }) => {
    play = onNote;
    tuner = opts.onTuner;
    return Promise.resolve({ stop() {}, setSensitivity() {} });
  },
  listAudioInputs: () => Promise.resolve([])
}));
let take: (data: Float32Array, sampleRate: number) => Promise<void>;
let loud: () => void;
vi.mock('../audio/strum', async (original) => ({
  ...(await original<typeof import('../audio/strum')>()),
  startStrumCapture: (onTake: typeof take, opts: { onLoud: typeof loud }) => {
    take = onTake;
    loud = opts.onLoud;
    return Promise.resolve({ arm() {}, disarm() {}, trigger() {}, setSensitivity() {}, stop() {} });
  }
}));
vi.mock('../transcribe/detect', () => ({
  detectNotes: () => Promise.resolve([48, 52, 55].map(m => ({ midiFloat: m, start: 0, dur: 1, amp: 1 }))) // C major
}));

import PlayShapeBody from './PlayShapeBody.svelte';
import CagedBody from './CagedBody.svelte';
import type { PlayShapeConfig } from '../exercise/modes/types';
import type { CagedConfig } from '../exercise/caged/types';

const shape: PlayShapeConfig = {
  exercise: 'play-shape', enabledModes: ['ionian'], shapeVariant: 'octave', octaveJudge: 'pitch', boxSpan: 4,
  maxFret: 22, durationSec: 300, continuous: true, showFretNumbers: true, playSound: false, drone: true,
  highlightCharacteristic: false, fixedRootNote: 'D', inputMode: 'mic', micSensitivity: 0.5, micDeviceId: null,
  displayNotePercentage: 0
};
const caged: CagedConfig = {
  exercise: 'caged', cagedVariant: 'find-tones', enabledShapes: ['C'], qualities: ['major'], include7th: false,
  fixedRootNote: 'C', maxFret: 12, durationSec: 300, continuous: true, showFretNumbers: true, playSound: false,
  inputMode: 'mic', micJudge: 'notes', micSensitivity: 0.5, micDeviceId: null
};
const handlers = { onComplete: () => {}, onAbort: () => {} };

// Advance time in mic-frame steps; `frame` is what the mic hears each time.
async function run(ms: number, frame: () => void) {
  for (let t = 0; t < ms; t += 20) { frame(); await vi.advanceTimersByTimeAsync(20); }
}
const hears = (note: string | null) => () => tuner(note ? { note, cents: 0 } : null);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe.each([
  ['Play the Shape', () => render(PlayShapeBody, { props: { config: shape, ...handlers } })],
  ['CAGED single notes', () => render(CagedBody, { props: { config: caged, ...handlers } })]
])('%s', (_name, mount) => {
  async function finishShape() {
    const { container } = mount();
    await vi.advanceTimersByTimeAsync(0);
    const done = () => container.querySelector('.continue-hint') !== null;
    for (let round = 0; round < 10 && !done(); round++)
      for (let m = 40; m <= 88 && !done(); m++) { play(m); await tick(); }
    expect(done()).toBe(true);
    return done;
  }

  it('holds the finished shape, then moves on in silence', async () => {
    const done = await finishShape();
    await run(1400, hears(null));
    expect(done()).toBe(true);
    await run(300, hears(null));
    expect(done()).toBe(false);
  });

  it('waits for the last note to ring out', async () => {
    const done = await finishShape();
    await run(5000, hears('A4'));
    expect(done()).toBe(true);
    await run(500, hears(null));
    expect(done()).toBe(false);
  });

  it('still moves on after a pause', async () => {
    const done = await finishShape();
    await fireEvent.keyDown(window, { key: ' ' });
    await run(4000, hears(null));
    await fireEvent.keyDown(window, { key: ' ' });
    await run(1800, hears(null));
    expect(done()).toBe(false);
  });
});

it('Play the Shape does not wait for its own drone', async () => {
  const { container } = render(PlayShapeBody, { props: { config: shape, ...handlers } });
  await vi.advanceTimersByTimeAsync(0);
  const done = () => container.querySelector('.continue-hint') !== null;
  for (let round = 0; round < 10 && !done(); round++)
    for (let m = 40; m <= 88 && !done(); m++) { play(m); await tick(); }
  expect(done()).toBe(true);
  await run(1800, hears('D3'));
  expect(done()).toBe(false);
});

it('CAGED strum waits for the chord to ring out', async () => {
  const { container } = render(CagedBody, { props: { config: { ...caged, micJudge: 'strum' }, ...handlers } });
  await vi.advanceTimersByTimeAsync(0);
  const done = () => container.querySelector('.continue-hint') !== null;
  await take(new Float32Array(10), 8000);
  await tick();
  expect(done()).toBe(true);
  await run(5000, () => loud?.());
  expect(done()).toBe(true);
  await run(500, () => {});
  expect(done()).toBe(false);
});
