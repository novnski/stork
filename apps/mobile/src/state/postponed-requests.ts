import type { RuntimeRequestId } from "@novnski/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";

import { appAtomRegistry } from "./atom-registry";

/**
 * Questions and approvals the user put off with "Later". The composer goes back to writing messages
 * and keeps a reminder until each one is answered. Request ids are never reused, so none is removed.
 */
export const postponedRequestIdsAtom = Atom.make<ReadonlySet<string>>(new Set<string>()).pipe(
  Atom.keepAlive,
  Atom.withLabel("mobile:postponed-requests"),
);

export function postponeRequest(requestId: RuntimeRequestId) {
  appAtomRegistry.update(postponedRequestIdsAtom, (ids) => new Set(ids).add(requestId));
}

export function resumeRequest(requestId: RuntimeRequestId) {
  appAtomRegistry.update(postponedRequestIdsAtom, (ids) => {
    const next = new Set(ids);
    next.delete(requestId);
    return next;
  });
}
