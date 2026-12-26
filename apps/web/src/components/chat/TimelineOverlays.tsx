import { T, useGT } from "gt-react";
import { ChevronDownIcon, PaperclipIcon, XIcon } from "@novnski/icons";

import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export function WorkspaceFileDropOverlay() {
  return (
    <div
      className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary/60 bg-primary/[0.035]"
      data-chat-workspace-drop-overlay="true"
    >
      <div
        role="status"
        className="flex items-center gap-2 rounded-full border border-primary/25 bg-background/95 px-4 py-2.5 text-sm font-medium text-foreground shadow-lg"
      >
        <PaperclipIcon className="size-4 text-primary" aria-hidden="true" />
        <T>Drop files to attach</T>
      </div>
    </div>
  );
}

/**
 * Sits `bottom` pixels up, clear of the composer and its attached banners. The summary names
 * what waits at the end of the timeline, which is out of view while it shows.
 */
export function ScrollToEndButton(props: {
  readonly bottom: number;
  readonly summary: string | null;
  readonly onScrollToEnd: () => void;
  readonly onDismiss?: (() => void) | undefined;
}) {
  const gt = useGT();
  return (
    <div
      className="chat-scroll-to-bottom pointer-events-none absolute z-30 flex justify-center py-1.5"
      style={{ bottom: props.bottom }}
    >
      <div
        role="group"
        className="group/scroll-pill pointer-events-auto inline-flex h-8 items-center rounded-full border border-border bg-popover/95 text-foreground shadow-md ring-1 ring-black/6 backdrop-blur-md transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 dark:border-white/18 dark:bg-card/95 dark:shadow-lg dark:ring-white/8 dark:hover:border-white/28"
      >
        <button
          type="button"
          data-scroll-to-end="true"
          onPointerDown={(event) => event.preventDefault()}
          onClick={props.onScrollToEnd}
          className="inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <ChevronDownIcon className="size-3.5 text-foreground/85" aria-hidden />
          <T>Scroll to end</T>
          {props.summary === null ? null : (
            <span className="text-muted-foreground">
              <span aria-hidden>· </span>
              {props.summary}
            </span>
          )}
        </button>
        {props.onDismiss ? (
          <span className="grid grid-cols-[0fr] opacity-0 transition-[grid-template-columns,opacity] duration-150 group-hover/scroll-pill:grid-cols-[1fr] group-hover/scroll-pill:opacity-100 group-focus-within/scroll-pill:grid-cols-[1fr] group-focus-within/scroll-pill:opacity-100 pointer-coarse:grid-cols-[1fr] pointer-coarse:opacity-100">
            <span className="flex items-center overflow-hidden">
              <span className="h-3.5 w-px shrink-0 bg-border/80" aria-hidden />
              <SharedTooltipTrigger
                label={gt`Dismiss`}
                render={
                  <button
                    type="button"
                    data-scroll-to-end-dismiss="true"
                    aria-label={gt`Dismiss scroll to end`}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={props.onDismiss}
                    className="inline-flex h-8 w-7 shrink-0 cursor-pointer items-center justify-center rounded-r-full text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  />
                }
              >
                <XIcon className="size-3.5" aria-hidden />
              </SharedTooltipTrigger>
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
