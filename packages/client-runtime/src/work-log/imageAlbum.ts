/** Where a tile sits in an album, as fractions of the album's width and height. */
export interface AlbumTile {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AlbumLayout {
  /** The album's width divided by its height. */
  readonly aspectRatio: number;
  readonly tiles: ReadonlyArray<AlbumTile>;
}

const tile = (x: number, y: number, width: number, height: number): AlbumTile => ({
  x,
  y,
  width,
  height,
});

const LAYOUTS: Record<2 | 3 | 4 | 5, AlbumLayout> = {
  2: { aspectRatio: 2, tiles: [tile(0, 0, 0.5, 1), tile(0.5, 0, 0.5, 1)] },
  3: {
    aspectRatio: 1.8,
    tiles: [tile(0, 0, 0.6, 1), tile(0.6, 0, 0.4, 0.5), tile(0.6, 0.5, 0.4, 0.5)],
  },
  4: {
    aspectRatio: 1.6,
    tiles: [
      tile(0, 0, 0.5, 0.5),
      tile(0.5, 0, 0.5, 0.5),
      tile(0, 0.5, 0.5, 0.5),
      tile(0.5, 0.5, 0.5, 0.5),
    ],
  },
  5: {
    aspectRatio: 2,
    tiles: [
      tile(0, 0, 0.5, 1),
      tile(0.5, 0, 0.25, 0.5),
      tile(0.75, 0, 0.25, 0.5),
      tile(0.5, 0.5, 0.25, 0.5),
      tile(0.75, 0.5, 0.25, 0.5),
    ],
  },
};

export const ALBUM_TILE_COUNT = 5;
/** Files deleted since are left out, so an album asks for a few more than it has room for. */
export const ALBUM_CANDIDATE_COUNT = 12;

/** One picture out of several; null for a picture on its own, which keeps its shape. */
export function albumLayout(count: number): AlbumLayout | null {
  return count < 2 ? null : LAYOUTS[Math.min(count, ALBUM_TILE_COUNT) as 2 | 3 | 4 | 5];
}
