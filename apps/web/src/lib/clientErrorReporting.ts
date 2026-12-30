import { extractAppStackFrames, scrubErrorTag } from "@novnski/shared/telemetryScrub";

/**
 * What a report says about an error: its class and app frames. Undefined when there is no error
 * value, as in the `error` event browsers fire for a ResizeObserver loop.
 */
export function describeClientError(error: unknown) {
  if (error === null || error === undefined) return undefined;
  return {
    errorTag: scrubErrorTag(error instanceof Error ? error.name : typeof error),
    appFrames: extractAppStackFrames(error),
  };
}
