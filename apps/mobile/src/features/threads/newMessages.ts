import {
  createReadLedger,
  followChatVisit,
  openChatVisit,
} from "@novnski/client-runtime/work-log/new-messages";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { useIsFocused } from "@react-navigation/native";
import * as Atom from "effect/reactivity/Atom";
import { useEffect, useState } from "react";

import { useAppForeground } from "../../lib/appState";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentThreadShells } from "../../state/threads";
import type { ThreadFeedRow } from "./pending-thread-feed";

const RETURN_SETTLE_MS = 300;
const readLedger = createReadLedger();

/** How many agent messages wait below what the user has read in a chat. */
export const newMessagesBelowAtom = Atom.family((threadKey: string) =>
  Atom.make(0).pipe(Atom.withLabel(`mobile:new-messages-below:${threadKey}`)),
);

/** Remembers that the user has read `rows` before `end`, and counts what is left. */
export function readThroughRow(threadKey: string, rows: ReadonlyArray<ThreadFeedRow>, end: number) {
  const count = readLedger.read(threadKey, rows, end);
  const atom = newMessagesBelowAtom(threadKey);
  if (appAtomRegistry.get(atom) !== count) appAtomRegistry.set(atom, count);
}

/** Whether the app is in front, for long enough that its connection knows whether it is behind. */
function useSettledForeground() {
  const foreground = useAppForeground();
  const [settled, setSettled] = useState(foreground);
  if (settled && !foreground) setSettled(false);
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- waits for the connection to notice the app was suspended
  useEffect(() => {
    if (!foreground || settled) return;
    const timer = setTimeout(() => setSettled(true), RETURN_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [foreground, settled]);
  return foreground && settled;
}

/** Where the "New messages" line goes in the open chat, kept until the user leaves it. */
export function useNewMessages(
  threadRef: ScopedThreadRef,
  rows: ReadonlyArray<ThreadFeedRow>,
  isLive: boolean,
) {
  const foreground = useSettledForeground();
  // The native stack keeps a covered chat mounted.
  const focused = useIsFocused();
  const viewed = foreground && focused;
  const [visitState, setVisit] = useState(() => {
    const threadKey = scopedThreadKey(threadRef.environmentId, threadRef.threadId);
    const shell = appAtomRegistry.get(environmentThreadShells.threadShellAtom(threadRef));
    return openChatVisit({
      threadKey,
      viewed,
      readAt: readLedger.readAt(threadKey),
      lastVisitedAt: shell?.lastVisitedAt,
      updatedAt: shell?.updatedAt ?? null,
    });
  });
  const { visit, startIndex } = followChatVisit(visitState, viewed, rows, isLive);
  if (visit !== visitState) setVisit(visit);
  return {
    viewed,
    /** The chat gained something since the user last had it open. */
    opensWithNews: visit.span !== null,
    firstRowId: rows[startIndex]?.id ?? null,
  };
}
