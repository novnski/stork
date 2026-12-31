import { THREAD_HISTORY_MAX_CONSECUTIVE_AUTO_LOADS } from "../state/threadHistoryAutoLoad.ts";

/** Pages of earlier history the library read since it last found an image. */
export interface LibrarySearch {
  readonly imageCount: number;
  readonly loading: boolean;
  readonly pages: number;
}

/**
 * A thread opens with its recent turns only, so its library reads further back by itself. It stops
 * to ask once several pages in a row held no image: a long thread without any would otherwise load
 * whole. Returns `current` itself while nothing changed.
 */
export function nextLibrarySearch(
  current: LibrarySearch,
  { imageCount, loading }: Pick<LibrarySearch, "imageCount" | "loading">,
): LibrarySearch {
  if (current.imageCount !== imageCount) return { imageCount, loading, pages: 0 };
  if (current.loading === loading) return current;
  return { imageCount, loading, pages: loading ? current.pages + 1 : current.pages };
}

export function librarySearchAsks(search: LibrarySearch): boolean {
  return search.pages >= THREAD_HISTORY_MAX_CONSECUTIVE_AUTO_LOADS;
}
