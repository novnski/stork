import { messagePreviewLine } from "@novnski/client-runtime/work-log/presentation";
import { turnItemNeedsDetailFetch } from "@novnski/client-runtime/work-log/item-detail";
import { graphemePrefix } from "@novnski/shared/graphemes";
import { part, plural, T, useGT } from "gt-react";
import { use } from "react";

import { textDirection } from "~/textDirection";
import { AgentBubble } from "./TimelineRowParts";
import { TimelineRowCtx, type TimelineRow, type TimelineWorkEntry } from "./timelineRowContext";
import { ReasoningTraceEntry } from "./TimelineWorkEntryRow";

// Longer than the four lines a folded bubble shows, so "Read more" always has more to show.
const FOLDED_THOUGHT_LENGTH = 320;
// More than four lines hold at the chat's width, so the bubble and not this cuts the text.
const PREVIEW_MAX_LENGTH = 600;

function thoughtFolds({ detail = "", projectedItem }: TimelineWorkEntry) {
  return (
    detail.trim().length > FOLDED_THOUGHT_LENGTH ||
    (projectedItem !== undefined && turnItemNeedsDetailFetch(projectedItem.item))
  );
}

/** What the agent was thinking between two messages, as a quieter message of its own. */
export function ThoughtsTimelineRow({ row }: { row: Extract<TimelineRow, { kind: "thoughts" }> }) {
  const ctx = use(TimelineRowCtx);
  const gt = useGT();
  const { entries, expanded } = row;
  const latest = entries.at(-1)!;
  const folds = entries.length > 1 || thoughtFolds(latest);
  const preview =
    folds && !expanded
      ? messagePreviewLine(graphemePrefix(latest.detail ?? "", PREVIEW_MAX_LENGTH))
      : null;

  return (
    <AgentBubble
      quiet
      groupedWithNext={row.groupedWithNext}
      groupedWithPrevious={row.groupedWithPrevious}
    >
      <p className="mb-1 text-xs font-medium text-muted-foreground select-none">
        {gt`${plural(
          { count: entries.length },
          {
            one: "Thought",
            other: part`${{ count: entries.length }} thoughts`,
          },
        )}`}
      </p>
      {preview !== null ? (
        <p dir={textDirection(preview)} className="line-clamp-4 text-prose wrap-anywhere">
          {preview}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {entries.map((entry) => (
            <ReasoningTraceEntry
              key={entry.id}
              entry={entry}
              isStreaming={false}
              className="text-inherit"
            />
          ))}
        </div>
      )}
      {folds ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => ctx.onToggleWorkGroup(row.groupId, row.id)}
          className="mt-1 cursor-pointer rounded text-chrome font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11"
        >
          {expanded ? <T>Show less</T> : <T>Read more</T>}
        </button>
      ) : null}
    </AgentBubble>
  );
}
