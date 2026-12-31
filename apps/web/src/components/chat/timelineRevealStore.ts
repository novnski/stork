import { create } from "zustand";

/** Marks the image a jump landed on, so the timeline can center it inside a tall album. */
export const REVEALED_IMAGE_ID = "revealed-timeline-image";

interface TimelineReveal {
  readonly threadKey: string;
  readonly itemId: string;
}

/** A jump to one item of a thread, held until that thread's timeline can show it. */
export const useTimelineRevealStore = create<{ readonly request: TimelineReveal | null }>(() => ({
  request: null,
}));

export function revealTimelineItem(threadKey: string, itemId: string) {
  useTimelineRevealStore.setState({ request: { threadKey, itemId } });
}

export function finishTimelineReveal(request: TimelineReveal) {
  useTimelineRevealStore.setState((state) => (state.request === request ? { request: null } : {}));
}
