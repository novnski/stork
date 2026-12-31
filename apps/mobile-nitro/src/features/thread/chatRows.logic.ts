type RowFrame = { readonly y: number; readonly height: number };

/**
 * How far down the chat is on screen: the rows before `end` have been reached, and `below` is the
 * distance from the chat's end to `bottom`, the top edge of the composer.
 */
export function readingPosition(
  rowIds: ReadonlyArray<string>,
  frameOf: (rowId: string) => RowFrame | null,
  bottom: number,
): { readonly end: number; readonly below: number } {
  // A cell the list has put aside is outside the window, and measures from its own corner.
  const frameAt = (index: number) => {
    const frame = rowIds[index] === undefined ? null : frameOf(rowIds[index]);
    return frame === null || frame.y === 0 ? null : frame;
  };
  const last = frameAt(rowIds.length - 1);
  const below = last === null ? Infinity : last.y + last.height - bottom;
  for (let index = rowIds.length - 1; index >= 0; index -= 1) {
    const frame = frameAt(index);
    if (frame !== null && frame.y < bottom) return { end: index + 1, below };
  }
  return { end: 0, below };
}
