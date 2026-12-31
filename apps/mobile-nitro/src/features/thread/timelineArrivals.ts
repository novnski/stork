import { useLayoutEffect } from "react";
import type { ViewRef } from "nitro-ui-renderer";

import { type Entrance, playEntrance } from "../../ui/motion.ts";

const PENDING_ARRIVAL_MS = 500;
const TALL_ROW = 180;

/** Rows that arrived but are not on screen yet: the native list draws them a moment later. */
const pendingArrivals = new Map<string, number>();

export function announceArrivals(rowKeys: ReadonlyArray<string>) {
  const now = performance.now();
  for (const [key, expiresAt] of pendingArrivals) {
    if (expiresAt <= now) pendingArrivals.delete(key);
  }
  for (const key of rowKeys) pendingArrivals.set(key, now + PENDING_ARRIVAL_MS);
}

function takeArrival(rowKey: string): boolean {
  const expiresAt = pendingArrivals.get(rowKey);
  if (expiresAt === undefined) return false;
  pendingArrivals.delete(rowKey);
  return performance.now() < expiresAt;
}

export function arrivalEntrance(
  frame: { readonly width: number; readonly height: number },
  fromComposer: boolean,
): Entrance {
  if (fromComposer) return { y: 64, opacity: 0.35, seconds: 0.42 };
  if (frame.height >= TALL_ROW) return { y: 16, opacity: 0, seconds: 0.26 };
  // Views scale around their center, so the shift keeps the bottom left corner in place.
  const scale = 0.72;
  return {
    x: (-frame.width * (1 - scale)) / 2,
    y: (frame.height * (1 - scale)) / 2 + 6,
    scale,
    opacity: 0,
    seconds: 0.34,
  };
}

/** Plays the arrival announced for the row a cell now shows. */
export function useRowArrival(
  viewRef: { readonly current: ViewRef | null },
  rowKey: string,
  fromComposer: boolean,
) {
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (view === null || !takeArrival(rowKey)) return;
    // UIKit binds a cell with animations off and before its height is final, so play a frame later.
    view.opacity = 0;
    let stop = () => {
      view.opacity = 1;
    };
    const frame = requestAnimationFrame(() => {
      stop = playEntrance(view, arrivalEntrance(view.getFrame(), fromComposer));
    });
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [viewRef, rowKey, fromComposer]);
}
