import { useAtomValue } from "@effect/atom-react";
import {
  EMPTY_ENVIRONMENT_THREAD_STATE,
  type EnvironmentThreadState,
} from "@novnski/client-runtime/state/threads";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { useEffect, useState } from "react";

import { useQuietThreadShell } from "../state/entities";
import { environmentThreadStateAtom } from "../state/threads";
import type { ThreadRouteTarget } from "../threadRoutes";
import { threadRouteTargetKey } from "./useShownThreadRouteTarget";

/** Past this the new thread opens without its messages, so a slow connection still answers a click. */
const THREAD_SWITCH_HOLD_MS = 250;

const NO_THREAD_STATE_ATOM = Atom.make(AsyncResult.success(EMPTY_ENVIRONMENT_THREAD_STATE));
const canShowThread = (result: AsyncResult.AsyncResult<EnvironmentThreadState, unknown>) => {
  const state = Option.getOrNull(AsyncResult.value(result));
  if (state === null) return AsyncResult.isFailure(result);
  return Option.isSome(state.data) || Option.isSome(state.error) || state.status === "deleted";
};

/**
 * The thread to show while the route moves between threads. The one being left stays until the
 * other's messages are here, so a switch is one change instead of an empty chat and then a full one.
 */
export function useHeldThreadRouteTarget(target: ThreadRouteTarget | null) {
  const [shown, setShown] = useState(target);
  const [overdueKey, setOverdueKey] = useState<string | null>(null);
  const targetRef = target?.kind === "server" ? target.threadRef : null;
  const shownRef = shown?.kind === "server" ? shown.threadRef : null;
  const targetKey = threadRouteTargetKey(target);
  const shownKey = threadRouteTargetKey(shown);
  const ready = useAtomValue(
    targetRef === null
      ? NO_THREAD_STATE_ATOM
      : environmentThreadStateAtom(targetRef.environmentId, targetRef.threadId),
    canShowThread,
  );
  // An archived or deleted thread is gone already; there is nothing to keep showing.
  const shownExists = useQuietThreadShell(shownRef) !== null;
  const held =
    targetRef !== null &&
    shownRef !== null &&
    targetKey !== shownKey &&
    !ready &&
    shownExists &&
    overdueKey !== targetKey;
  if (!held && shownKey !== targetKey) setShown(target);
  if (!held && overdueKey !== null && ready) setOverdueKey(null);
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- a timer bounds how long the network may hold the switch
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setOverdueKey(targetKey), THREAD_SWITCH_HOLD_MS);
    return () => clearTimeout(timer);
  }, [held, targetKey]);
  return { target: held ? shown : target, held };
}
