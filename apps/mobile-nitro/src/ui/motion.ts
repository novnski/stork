import { useLayoutEffect, useRef, useState } from "react";
import { Platform } from "nitro-ui-core";
import { AnimationCurve, type ViewRef } from "nitro-ui-renderer";

export interface Entrance {
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly opacity: number;
  readonly seconds: number;
}

/**
 * Moves `view` from `from` into its place; the returned stop puts it there at once. Android's timed
 * animator follows the system's "Remove animations". iOS tells JS nothing about Reduce Motion.
 */
export function playEntrance(view: ViewRef, from: Entrance): () => void {
  const scale = from.scale ?? 1;
  view.opacity = from.opacity;
  view.setScale(scale, scale, 1);
  view.setTranslation(from.x ?? 0, from.y ?? 0, 0);
  const settle = () => {
    view.opacity = 1;
    view.setScale(1, 1, 1);
    view.setTranslation(0, 0, 0);
  };
  const animator =
    Platform.OS === "ios"
      ? view.animateSpring(from.seconds, 0.82, settle)
      : view.animate(from.seconds, AnimationCurve.EaseOut, settle);
  animator.startAnimation();
  return () => {
    animator.stopAnimation(true);
    settle();
  };
}

/** A ref for a view that plays `from` once, as it mounts. */
export function useEntrance(from: Entrance) {
  const ref = useRef<ViewRef | null>(null);
  const [entrance] = useState(from);
  useLayoutEffect(() => {
    const view = ref.current;
    return view === null ? undefined : playEntrance(view, entrance);
  }, [entrance]);
  return ref;
}
