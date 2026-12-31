import { useMessages } from "gt-react";
import { createContext, type ReactNode } from "react";
import { cn } from "~/lib/utils";
import { type TimestampFormat } from "@novnski/contracts/settings";
import { formatChatTimestampTooltip, formatDayAwareTimestamp } from "../../timestampFormat";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export const MESSAGE_HEADING_LEVEL = 3;

/** How headings name the thread owner's messages. Unset, the reader is the owner: "You". */
export const OwnerMessageAuthorContext = createContext<string | undefined>(undefined);

export function MessageAuthorHeading({ children }: { children: string }) {
  return <h3 className="sr-only select-none">{children}</h3>;
}

/** Corners where two messages from the same sender meet, so a run of them reads as one group. */
export function agentBubbleCornerClassName(row: {
  readonly groupedWithNext?: boolean | undefined;
  readonly groupedWithPrevious?: boolean | undefined;
}) {
  return cn(
    "rounded-3xl",
    row.groupedWithPrevious && "rounded-tl-lg",
    row.groupedWithNext ? "rounded-bl-lg" : "rounded-bl-md",
  );
}

/** Everything the agent puts in the chat besides its replies: a thought, or what it is doing. */
export function AgentBubble(props: {
  readonly quiet?: boolean;
  readonly groupedWithNext?: boolean | undefined;
  readonly groupedWithPrevious?: boolean | undefined;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "chat-response w-fit max-w-[min(100%,35rem)] min-w-0 px-4 py-3 leading-relaxed",
        agentBubbleCornerClassName(props),
        props.quiet ? "chat-bubble-quiet text-foreground/75" : "chat-bubble",
        props.className,
      )}
    >
      {props.children}
    </div>
  );
}

// Everything inside takes the bubble's ink: the page's text and link colors vanish on the accent.
export const OWN_BUBBLE_CLASS_NAME =
  "bg-primary text-primary-foreground [--chat-link-foreground:var(--primary-foreground)] [--context-chip-message:var(--primary-foreground)] [--contrast-message-foreground:var(--primary-foreground)] [&_.chat-markdown_a:not(.chat-markdown-file-link)]:underline";

export function TimelineRowTimestamp({
  createdAt,
  timestampFormat,
  className,
  alwaysVisible = false,
}: {
  createdAt: string;
  timestampFormat: TimestampFormat;
  className?: string;
  alwaysVisible?: boolean;
}) {
  const m = useMessages();
  return (
    <SharedTooltipTrigger
      holdPositionOnExit={!alwaysVisible}
      render={
        <span
          className={cn(
            "pointer-events-none absolute me-1 shrink-0 whitespace-nowrap rounded-md text-muted-foreground text-xs tabular-nums opacity-0 group-hover/timeline-row:pointer-events-auto group-hover/timeline-row:static group-hover/timeline-row:opacity-100 group-focus-within/timeline-row:pointer-events-auto group-focus-within/timeline-row:static group-focus-within/timeline-row:opacity-100",
            alwaysVisible && "pointer-events-auto static opacity-100",
            className,
          )}
        />
      }
      label={formatChatTimestampTooltip(createdAt, timestampFormat, m)}
    >
      {formatDayAwareTimestamp(createdAt, timestampFormat, undefined, undefined, m)}
    </SharedTooltipTrigger>
  );
}

export function ActivityShimmerOverlay({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className="live-activity-focus pointer-events-none absolute inset-y-0 select-none"
    >
      <span className="live-activity-focus-counter block">
        <span className={cn("live-activity-focus-aligned block text-foreground", className)}>
          {children}
        </span>
      </span>
    </span>
  );
}
