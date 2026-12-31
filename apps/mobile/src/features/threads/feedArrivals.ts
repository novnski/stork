import { arrivedRows } from "@novnski/client-runtime/work-log/new-messages";

import type { ThreadFeedRow } from "./pending-thread-feed";

/** The list can mount a row a few frames after it joined; one scrolled to later just shows. */
const ARRIVAL_WINDOW_MS = 500;

const isOwnUnsentMessage = (row: ThreadFeedRow) =>
  row.type !== "guest-pending" && row.type !== "pending-fold" && row.pendingMessage !== undefined;

/**
 * Notes the rows that arrive while the chat is open. `live` is false while the chat still syncs,
 * when new rows are ones the user missed; only their own message arrives then.
 */
export function createFeedArrivals() {
  const arrivedAt = new Map<string, number>();
  let previous: ReadonlyArray<ThreadFeedRow> = [];
  let wasLive = false;
  const isArriving = (rowId: string) =>
    Date.now() - (arrivedAt.get(rowId) ?? -Infinity) < ARRIVAL_WINDOW_MS;
  return (rows: ReadonlyArray<ThreadFeedRow>, live: boolean) => {
    if (rows !== previous) {
      for (const id of arrivedAt.keys()) if (!isArriving(id)) arrivedAt.delete(id);
      for (const row of arrivedRows(previous, rows, (entry) => entry.id)) {
        if ((live && wasLive) || isOwnUnsentMessage(row)) arrivedAt.set(row.id, Date.now());
      }
      previous = rows;
    }
    wasLive = live;
    return isArriving;
  };
}
