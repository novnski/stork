import type { RuntimeRequestId } from "@novnski/contracts/baseSchemas";
import { create } from "zustand";

/**
 * Questions and approvals the user put off with "Later". The composer goes back to writing messages
 * and keeps a reminder until each one is answered. Request ids are never reused, so none is removed.
 */
const usePostponedRequestsStore = create<{ readonly ids: ReadonlySet<string> }>(() => ({
  ids: new Set(),
}));

export const usePostponedRequestIds = () => usePostponedRequestsStore((state) => state.ids);

export function postponeRequest(requestId: RuntimeRequestId) {
  usePostponedRequestsStore.setState(({ ids }) => ({ ids: new Set(ids).add(requestId) }));
}

export function resumeRequest(requestId: RuntimeRequestId) {
  usePostponedRequestsStore.setState(({ ids }) => {
    const next = new Set(ids);
    next.delete(requestId);
    return { ids: next };
  });
}
