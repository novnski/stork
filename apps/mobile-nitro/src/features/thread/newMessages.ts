import { scopedThreadKey } from "@novnski/client-runtime/environment";
import {
  createReadLedger,
  openChatVisit,
  type ChatRow,
} from "@novnski/client-runtime/work-log/new-messages";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import * as Atom from "effect/reactivity/Atom";
import { useEffect, useState } from "react";

import { useIsFocused } from "../../lib/screenState.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentThreadShells } from "../../state/threads.ts";
import type { readingPosition } from "./chatRows.logic.ts";

// KeyboardInsetView shows its scroll-to-end button from this distance on.
const SCROLL_TO_END_DISTANCE = 320;
// By then the connection knows whether it has to check in again.
const RETURN_SETTLE_MS = 300;

const readLedger = createReadLedger();

/** The count on the scroll-to-end button of a chat; 0 while the button is hidden. */
export const newMessagesBadgeAtom = Atom.family((_threadKey: string) => Atom.make(0));

export function openVisit(ref: ScopedThreadRef, viewed: boolean) {
  const threadKey = scopedThreadKey(ref);
  const shell = appAtomRegistry.get(environmentThreadShells.threadShellAtom(ref));
  return openChatVisit({
    threadKey,
    viewed,
    readAt: readLedger.readAt(threadKey),
    lastVisitedAt: shell?.lastVisitedAt,
    updatedAt: shell?.updatedAt ?? null,
  });
}

/**
 * Whether the user looks at the chat. A return from the background counts only once `caughtUp`:
 * what the agent wrote meanwhile reaches a suspended app after that. The events tell of it, since a
 * suspended app can hear of its background stay when it is active again.
 */
export function useChatViewed(caughtUp: boolean): boolean {
  const [away, setAway] = useState(() => currentAppState() === "background");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onAppStateChange((state) => {
      clearTimeout(timer);
      if (state === "background") setAway(true);
      if (state === "active") timer = setTimeout(() => setAway(false), RETURN_SETTLE_MS);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);
  const looking = useIsFocused() && !away;
  const [viewed, setViewed] = useState(looking);
  if (viewed !== looking && (viewed || caughtUp)) setViewed(looking);
  return viewed && looking;
}

/** Marks the rows before `end` as read; returns whether agent messages are left below them. */
export function readChat(
  threadKey: string,
  rows: ReadonlyArray<ChatRow>,
  { end, below }: ReturnType<typeof readingPosition>,
): boolean {
  const unread = readLedger.read(threadKey, rows, end);
  appAtomRegistry.set(newMessagesBadgeAtom(threadKey), below > SCROLL_TO_END_DISTANCE ? unread : 0);
  return unread > 0;
}
