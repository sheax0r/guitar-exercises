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

import SessionScreen from './SessionScreen.svelte';
import type { NoteNamesConfig } from '../exercise/notenames/types';

const config: NoteNamesConfig = {
  exercise: 'note-names', noteVariant: 'play', strings: [6], inputMode: 'mic', micSensitivity: 0.5,
  micDeviceId: null, maxFret: 5, durationSec: 300, continuous: true, showFretNumbers: true, playSound: false
};

// Advance time in mic-frame steps, with the string ringing or silent.
async function run(ms: number, ringing: boolean) {
  for (let t = 0; t < ms; t += 20) {
    tuner(ringing ? { note: 'E2', cents: 0 } : null);
    await vi.advanceTimersByTimeAsync(20);
  }
}

describe('NoteNamesBody "play the note" by mic: moving on', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0); // string 6, fret 0: low E (MIDI 40)
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  async function setup() {
    const { container } = render(SessionScreen, { props: { config, onComplete: () => {}, onAbort: () => {} } });
    await vi.advanceTimersByTimeAsync(0);
    return { container, answered: () => container.querySelector('.continue-hint') !== null };
  }

  it('holds a right answer 1.5 s and a wrong one 3 s', async () => {
    const { answered } = await setup();
    play(40); await tick();
    await run(1400, false);
    expect(answered()).toBe(true);
    await run(300, false);
    expect(answered()).toBe(false);

    play(41); await tick();
    await run(2900, false);
    expect(answered()).toBe(true);
    await run(300, false);
    expect(answered()).toBe(false);
  });

  it('waits for the string to stop ringing, ignoring brief dropouts', async () => {
    const { answered } = await setup();
    play(40); await tick();
    await run(5000, true);
    await run(100, false);
    await run(1000, true);
    expect(answered()).toBe(true);
    await run(500, false);
    expect(answered()).toBe(false);
  });

  it('still moves on after a pause during the answer', async () => {
    const { answered } = await setup();
    play(40); await tick();
    await fireEvent.keyDown(window, { key: ' ' });
    await run(4000, false);
    await fireEvent.keyDown(window, { key: ' ' });
    await run(1000, false);
    expect(answered()).toBe(true);
    await run(800, false);
    expect(answered()).toBe(false);
  });
});
