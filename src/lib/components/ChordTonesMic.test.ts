import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { tick } from 'svelte';
import { render, fireEvent } from '@testing-library/svelte';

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

import ChordTonesBody from './ChordTonesBody.svelte';
import type { ChordTonesConfig } from '../exercise/chordtones/types';

const config: ChordTonesConfig = {
  exercise: 'chord-tones', progression: 'ii-V-I', keyRoot: 'C', target: '3rd', backing: 'drone',
  tempo: 'untimed', bpm: 80, barsPerChord: 1, algorithm: 'fret-first', inputMode: 'mic',
  micSensitivity: 0.5, micDeviceId: null, maxFret: 12, durationSec: 300, continuous: true,
  showFretNumbers: true, playSound: false
};
const F4 = 65; // Dm7's 3rd nearest the open high E

// Advance time in mic-frame steps, with the mic hearing `note` or silence.
async function run(ms: number, note: string | null) {
  for (let t = 0; t < ms; t += 20) {
    tuner(note ? { note, cents: 0 } : null);
    await vi.advanceTimersByTimeAsync(20);
  }
}

describe('ChordTonesBody untimed by mic: moving on', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  async function setup() {
    const { container } = render(ChordTonesBody, { props: { config, onComplete: () => {}, onAbort: () => {} } });
    await vi.advanceTimersByTimeAsync(0);
    expect(container.textContent).toContain('Dm7');
    return () => container.querySelector('.target')!.textContent!;
  }

  it('holds a right answer 1.5 s', async () => {
    const target = await setup();
    play(F4); await tick();
    await run(1400, null);
    expect(target()).toContain('Dm7');
    await run(300, null);
    expect(target()).toContain('G7');
  });

  it('holds a wrong answer 3 s', async () => {
    const target = await setup();
    play(F4 + 1); await tick();
    await run(2900, null);
    expect(target()).toContain('Dm7');
    await run(300, null);
    expect(target()).toContain('G7');
  });

  it('waits for the note to ring out, but not for its own drone', async () => {
    const target = await setup();
    play(F4); await tick();
    await run(5000, 'F4');
    expect(target()).toContain('Dm7');
    await run(500, 'D3'); // the Dm7 drone, through the speakers
    expect(target()).toContain('G7');
  });

  it('still moves on after a pause during the answer', async () => {
    const target = await setup();
    play(F4); await tick();
    await fireEvent.keyDown(window, { key: ' ' });
    await run(4000, null);
    await fireEvent.keyDown(window, { key: ' ' });
    await run(1800, null);
    expect(target()).toContain('G7');
  });
});
