import { scopedThreadKey } from "@novnski/client-runtime/environment";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { useEffect, useState } from "react";

const TYPING_IDLE_MS = 1500;
const typedAtByThread = new Map<string, number>();

export function noteComposerTyping(ref: ScopedThreadRef) {
  typedAtByThread.set(scopedThreadKey(ref), performance.now());
}

/**
 * Whether a new request still waits for the user to stop typing, so the composer never changes
 * under their fingers.
 */
export function useRequestHeld(ref: ScopedThreadRef, requestId: string | null): boolean {
  const [askedId, setAskedId] = useState(requestId);
  useEffect(() => {
    if (requestId === askedId) return;
    let timer: ReturnType<typeof setTimeout>;
    const ask = () => {
      const typedAt = typedAtByThread.get(scopedThreadKey(ref)) ?? -Infinity;
      const wait = typedAt + TYPING_IDLE_MS - performance.now();
      if (wait > 0) timer = setTimeout(ask, wait);
      else setAskedId(requestId);
    };
    timer = setTimeout(ask, 0);
    return () => clearTimeout(timer);
  }, [askedId, ref, requestId]);
  return requestId !== null && requestId !== askedId;
}
