import {
  receiptFiles,
  type TurnReceipt as TurnReceiptData,
} from "@novnski/client-runtime/work-log/turn-receipt";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { ChevronDownIcon } from "@novnski/icons";
import { part, plural, T, useGT, useMessages } from "gt-react";
import { use, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { TimelineRowActivityCtx, TimelineRowCtx } from "./timelineRowContext";

/** What a finished turn changed, attached to its last message. */
export function TurnReceipt({ receipt }: { receipt: TurnReceiptData }) {
  const ctx = use(TimelineRowCtx);
  const activity = use(TimelineRowActivityCtx);
  const gt = useGT();
  const m = useMessages();
  const [open, setOpen] = useState(false);
  const { files, more, totals } = receiptFiles(receipt.summary);
  const { undo, durationMs, summary } = receipt;
  return (
    <div className="mt-3 -mx-1 min-w-[min(20rem,100%)]" data-turn-receipt="">
      <div className="overflow-hidden rounded-2xl bg-background/70">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-start text-sm transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-foreground tabular-nums">
              {gt`${plural(
                { count: totals.count },
                {
                  one: part`${{ count: totals.count }} file changed`,
                  other: part`${{ count: totals.count }} files changed`,
                },
              )}`}
            </span>
            <span className="flex flex-wrap gap-x-2 text-chrome text-muted-foreground tabular-nums">
              <LineCounts additions={totals.additions} deletions={totals.deletions} />
              {durationMs === null ? null : <span>· {formatDuration(durationMs, m)}</span>}
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
        {open ? (
          <ul className="border-t border-border/60 px-3.5 py-1.5 text-chrome tabular-nums">
            {files.map((file) => (
              <li key={file.path} className="flex min-w-0 items-center gap-3 py-1">
                {/* The file name is at the end, so a long path is cut at its start. */}
                <span className="min-w-0 flex-1 truncate text-start [direction:rtl]">
                  <bdi dir="ltr">{file.path}</bdi>
                </span>
                <LineCounts additions={file.additions} deletions={file.deletions} />
              </li>
            ))}
            {more > 0 ? (
              <li className="py-1 text-muted-foreground">
                {gt`${plural(
                  { count: more },
                  {
                    one: part`${{ count: more }} more file`,
                    other: part`${{ count: more }} more files`,
                  },
                )}`}
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
      {ctx.onOpenTurnDiff || undo ? (
        <div className="mt-2 flex gap-2">
          {ctx.onOpenTurnDiff ? (
            <Button
              size="sm-pill"
              variant="secondary"
              onClick={() => ctx.onOpenTurnDiff?.(summary.runId)}
            >
              <T>View changes</T>
            </Button>
          ) : null}
          {undo ? (
            <Button
              size="sm-pill"
              variant="secondary"
              disabled={activity.isRevertingCheckpoint || activity.isWorking}
              onClick={() => ctx.onRevertToTurnCount(undo.turnCount, undo.messageId)}
            >
              <T context="verb, takes back what the last turn did">Undo</T>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function LineCounts(props: { additions: number; deletions: number }) {
  return (
    <span className="shrink-0">
      <span className="text-success-foreground">+{props.additions}</span>{" "}
      <span className="text-destructive-foreground">−{props.deletions}</span>
    </span>
  );
}
