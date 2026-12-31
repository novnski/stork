import { parseThreadKey, threadKey } from "@novnski/client-runtime/state/entities";
import { appThreadOpens } from "@novnski/client-runtime/state/thread-search";
import { threadWokeAt } from "@novnski/client-runtime/state/thread-settled";
import { createThreadVisitTracker } from "@novnski/client-runtime/state/thread-visits";
import * as Atom from "effect/reactivity/Atom";

import { currentAppState, onAppStateChange } from "../platform/deviceSignals.ts";
import { environmentCatalog } from "./environments.ts";
import { environmentThreadShells, threadEnvironment } from "./threads.ts";

// A scheduled wake can take effect without a newer server update, so the tracker is told when one
// does and can clear Woke at once.
const wakeAwareVisitShell = Atom.family((key: string) => {
  const ref = parseThreadKey(key);
  return Atom.make((get) => {
    const shell = get(environmentThreadShells.threadShellAtom(ref));
    if (shell === null) return null;
    const nowMs = Date.now();
    const wokeAt = threadWokeAt(shell, { now: new Date(nowMs).toISOString() });
    const wakeAtMs = shell.snoozedUntil == null ? NaN : Date.parse(shell.snoozedUntil);
    if (wokeAt === null && wakeAtMs > nowMs) {
      const timer = setTimeout(
        () => get.refreshSelf(),
        Math.min(wakeAtMs - nowMs + 50, 2_147_483_647),
      );
      get.addFinalizer(() => clearTimeout(timer));
    }
    return { ...shell, wokeAt };
  }).pipe(Atom.withLabel(`nitro-thread-visit-shell:${key}`));
});

/** While mounted, the thread counts as seen: its row stops showing what the user watched here. */
export const threadVisitTracker = createThreadVisitTracker({
  threadOpens: appThreadOpens,
  threadShellAtom: (ref) => wakeAwareVisitShell(threadKey(ref)),
  sessionGenerationAtom: environmentCatalog.sessionGenerationAtom,
  visit: threadEnvironment.visit,
  viewingAtom: Atom.make((get) => {
    get.addFinalizer(onAppStateChange((state) => get.setSelf(state !== "background")));
    return currentAppState() !== "background";
  }).pipe(Atom.withLabel("nitro:app-viewed")),
});
