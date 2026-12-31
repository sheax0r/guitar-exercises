// How long a judged answer stays up before the next prompt.
export const HOLD_MS = { correct: 1500, wrong: 3000 };
const QUIET_MS = 300;

// Calls `next` after `holdMs`, and not until the mic has been quiet for
// QUIET_MS, so a note still ringing can't answer the next prompt. `lastRingAt`
// is the time of the last mic frame with a clear pitch (-Infinity without a
// mic). Returns a cancel function, so it can be an $effect's cleanup.
export function holdThenAdvance(holdMs: number, lastRingAt: () => number, next: () => void): () => void {
  let timer = setTimeout(function check() {
    if (Date.now() - lastRingAt() < QUIET_MS) timer = setTimeout(check, 50);
    else next();
  }, holdMs);
  return () => clearTimeout(timer);
}
