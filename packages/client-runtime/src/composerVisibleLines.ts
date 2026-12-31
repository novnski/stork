const MIN_VISIBLE_LINES = 4;
const MAX_VISIBLE_LINES = 8;

/**
 * How many lines a phone's composer shows before the draft scrolls inside it. A quarter of the
 * window leaves the chat in view above the keyboard, also in landscape.
 */
export function composerVisibleLines(windowHeight: number, lineHeight: number): number {
  return Math.min(
    MAX_VISIBLE_LINES,
    Math.max(MIN_VISIBLE_LINES, Math.floor((windowHeight * 0.25) / lineHeight)),
  );
}
