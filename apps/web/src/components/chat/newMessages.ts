import { parseScopedThreadKey } from "@novnski/client-runtime/environment";
import {
  createReadLedger,
  followChatVisit,
  openChatVisit,
} from "@novnski/client-runtime/work-log/new-messages";
import { useState, useSyncExternalStore } from "react";
import { create } from "zustand";

import { getDocumentActivity, subscribeDocumentActivity } from "~/lib/documentActivity";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { readThreadShell } from "~/state/entities";
import { useUiStateStore } from "~/uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import type { MessagesTimelineRow } from "./MessagesTimeline.logic";

const readLedger = createReadLedger();

const useNewMessagesBelowStore = create<{ readonly countByThread: Record<string, number> }>(() => ({
  countByThread: {},
}));

/** How many agent messages wait below what the user has read in a chat. */
export const useNewMessagesBelow = (threadKey: string) =>
  useNewMessagesBelowStore((state) => state.countByThread[threadKey] ?? 0);

/** Remembers that the user has read `rows` before `end`, and counts what is left. */
export function readThroughRow(
  threadKey: string,
  rows: ReadonlyArray<MessagesTimelineRow>,
  end: number,
) {
  const count = readLedger.read(threadKey, rows, end);
  const { countByThread } = useNewMessagesBelowStore.getState();
  if ((countByThread[threadKey] ?? 0) === count) return;
  const { [threadKey]: _, ...others } = countByThread;
  useNewMessagesBelowStore.setState({
    countByThread: count === 0 ? others : { ...others, [threadKey]: count },
  });
}

function openVisit(threadKey: string, viewed: boolean) {
  const ref = parseScopedThreadKey(threadKey);
  const shell = ref ? readThreadShell(ref) : null;
  return openChatVisit({
    threadKey,
    viewed,
    readAt: readLedger.readAt(threadKey),
    lastVisitedAt: resolveThreadLastVisitedAt(
      shell?.lastVisitedAt,
      useUiStateStore.getState().threadLastVisitedAtById[threadKey],
    ),
    updatedAt: shell?.updatedAt ?? null,
  });
}

/** Whether a chat gained something since the user last had it open. */
export const opensWithNewMessages = (threadKey: string) => openVisit(threadKey, true).span !== null;

/** Where the "New messages" line goes in the open chat, kept until the user leaves it. */
export function useNewMessages(
  threadKey: string,
  rows: ReadonlyArray<MessagesTimelineRow>,
  syncing: boolean,
) {
  const view = useOwnerWindow();
  const viewed = useSyncExternalStore(
    (listener) => subscribeDocumentActivity(listener, view),
    () => {
      const { visible, focused } = getDocumentActivity(view);
      return visible && focused;
    },
  );
  const [visitState, setVisit] = useState(() => openVisit(threadKey, viewed));
  const { visit, startIndex } = followChatVisit(
    visitState.threadKey === threadKey ? visitState : openVisit(threadKey, viewed),
    viewed,
    rows,
    !syncing,
  );
  if (visit !== visitState) setVisit(visit);
  return {
    viewed,
    /** The chat gained something since the user last had it open. */
    opensWithNews: visit.span !== null,
    firstRowId: rows[startIndex]?.id ?? null,
  };
}
