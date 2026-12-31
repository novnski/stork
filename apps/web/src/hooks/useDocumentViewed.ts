import { useSyncExternalStore } from "react";

import { getDocumentActivity, subscribeDocumentActivity } from "../lib/documentActivity";

const NOT_WATCHING = () => () => {};

function documentIsViewed() {
  const { visible, focused } = getDocumentActivity();
  return visible && focused;
}

/** Whether the user is looking at the app. Pass `false` where the answer is not needed. */
export function useDocumentViewed(enabled = true): boolean {
  return useSyncExternalStore(enabled ? subscribeToDocument : NOT_WATCHING, () =>
    enabled ? documentIsViewed() : false,
  );
}

function subscribeToDocument(listener: () => void) {
  return subscribeDocumentActivity(listener);
}
