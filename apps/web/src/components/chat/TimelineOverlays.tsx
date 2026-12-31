import { part, plural, T, useGT } from "gt-react";
import { ChevronDownIcon, PaperclipIcon, XIcon } from "@novnski/icons";

import { cn } from "~/lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useNewMessagesBelow } from "./newMessages";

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
 * Sits `bottom` pixels up, clear of the composer and its attached banners. The badge counts agent
 * messages the user has not read; the summary names what else waits at the end of the timeline.
 */
export function ScrollToEndButton(props: {
  readonly bottom: number;
  readonly threadKey: string;
  readonly summary: string | null;
  readonly onScrollToEnd: () => void;
  readonly onDismiss?: (() => void) | undefined;
}) {
  const gt = useGT();
  const newMessages = useNewMessagesBelow(props.threadKey);
  return (
    <div
      className="chat-scroll-to-bottom chat-composer-lane pointer-events-none absolute z-30 pb-2"
      style={{ bottom: props.bottom }}
    >
      <div className="chat-content-lane flex justify-end">
        <div
          role="group"
          className="group/scroll-pill pointer-events-auto relative inline-flex h-10 items-center rounded-full border border-border bg-popover/95 text-foreground shadow-md backdrop-blur-md transition-[border-color,opacity,scale] duration-150 hover:border-foreground/25 starting:opacity-0 motion-safe:starting:scale-75 dark:border-white/18 dark:bg-card/95 dark:shadow-lg dark:hover:border-white/28"
        >
          {props.onDismiss ? (
            <span className="grid grid-cols-[0fr] opacity-0 transition-[grid-template-columns,opacity] duration-150 group-hover/scroll-pill:grid-cols-[1fr] group-hover/scroll-pill:opacity-100 group-focus-within/scroll-pill:grid-cols-[1fr] group-focus-within/scroll-pill:opacity-100 pointer-coarse:hidden">
              <span className="flex items-center overflow-hidden">
                <SharedTooltipTrigger
                  label={gt`Dismiss`}
                  render={
                    <button
                      type="button"
                      data-scroll-to-end-dismiss="true"
                      aria-label={gt`Dismiss scroll to end`}
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={props.onDismiss}
                      className="inline-flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center rounded-s-full ps-1 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    />
                  }
                >
                  <XIcon className="size-3.5" aria-hidden />
                </SharedTooltipTrigger>
              </span>
            </span>
          ) : null}
          <button
            type="button"
            data-scroll-to-end="true"
            aria-label={
              newMessages === 0
                ? undefined
                : gt`${plural(
                    { count: newMessages },
                    {
                      one: part`Scroll to end, ${{ count: newMessages }} new message`,
                      other: part`Scroll to end, ${{ count: newMessages }} new messages`,
                    },
                  )}`
            }
            onPointerDown={(event) => event.preventDefault()}
            onClick={props.onScrollToEnd}
            className={cn(
              "inline-flex h-full min-w-[2.375rem] cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              props.summary !== null && "ps-3.5 pe-2.5",
            )}
          >
            {props.summary === null ? null : (
              <span className="text-muted-foreground">{props.summary}</span>
            )}
            <span className="sr-only">
              <T>Scroll to end</T>
            </span>
            <ChevronDownIcon className="size-4.5" aria-hidden />
          </button>
          {newMessages > 0 ? (
            <span
              aria-hidden
              data-new-messages-count=""
              className="pointer-events-none absolute -top-2 end-0 min-w-5 rounded-full bg-primary px-1.5 text-center text-xs/5 font-semibold text-primary-foreground tabular-nums"
            >
              {newMessages > 99 ? "99+" : newMessages}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
