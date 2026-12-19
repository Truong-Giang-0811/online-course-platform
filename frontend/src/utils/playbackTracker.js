// Collect only contiguous portions which could have played between two samples.
// YouTube has no seek event, so compare movement to elapsed time and playback rate.
export function createPlaybackTracker() {
  let previous = null;
  let ranges = [];

  const sample = (position, time, rate) => {
    if (!Number.isFinite(position) || !Number.isFinite(time) || !(rate > 0)) {
      previous = null;
      return;
    }
    if (previous) {
      const elapsed = (time - previous.time) / 1000;
      const delta = position - previous.position;
      if (delta === 0 && elapsed >= 0 && elapsed <= 1.5) return;
      // Long sampling gaps are ambiguous (background tab, buffering or seeking).
      if (elapsed > 0 && elapsed <= 1.5 && delta > 0 && delta <= elapsed * Math.max(previous.rate, rate) + 0.25) {
        const last = ranges.at(-1);
        if (last && last.end === previous.position && position - last.start <= 10) {
          last.end = position;
        } else {
          for (let start = previous.position; start < position; start += 10) {
            ranges.push({ start, end: Math.min(start + 10, position) });
          }
        }
      }
    }
    previous = { position, time, rate };
  };

  return {
    sample,
    reset: () => { previous = null; },
    takeRanges: () => {
      const collected = ranges;
      ranges = [];
      return collected;
    },
  };
}
