import {
  FILE_READ_PREVIEW_LINES,
  type FileReadExcerpt,
} from "@novnski/client-runtime/work-log/item-detail";
import { useGT } from "gt-react";
import { memo, useId, useState } from "react";

import { formatWorkspaceRelativePath } from "../../filePathDisplay";
import { cn } from "../../lib/utils";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { InlineButton } from "../ui/button";
import { MessageCopyButton } from "./MessageCopyButton";
import {
  FileToolResultPath,
  fileToolResultFrameClassName,
  fileToolResultGridClassName,
  fileToolResultLineNumberClassName,
  fileToolResultTextClassName,
} from "./FileToolResult";
import {
  FILE_READ_HIGHLIGHT_CHUNK_SIZE,
  useFileReadHighlighting,
  type FileReadHighlightedChunk,
} from "./useFileReadHighlighting";

const FileReadCodeChunk = memo(function FileReadCodeChunk({
  source,
  start,
  lineStart,
  highlighted,
}: {
  readonly source: ReadonlyArray<string>;
  readonly start: number;
  readonly lineStart: number | null;
  readonly highlighted: FileReadHighlightedChunk | undefined;
}) {
  const end = Math.min(source.length, start + FILE_READ_HIGHLIGHT_CHUNK_SIZE);
  return (
    <div data-file-read-chunk-end={end} className="col-span-full grid grid-cols-subgrid">
      {source.slice(start, end).map((text, index) => {
        const line = start + index;
        const tokens = highlighted?.[index];
        return (
          <div key={line} className="contents">
            {lineStart !== null ? (
              <span
                aria-hidden
                className={cn(fileToolResultLineNumberClassName, "text-muted-foreground/80")}
              >
                {lineStart + line}
              </span>
            ) : null}
            <code className="block min-h-[1lh] font-mono whitespace-pre-wrap wrap-anywhere text-foreground/90">
              {tokens
                ? tokens.map((token) => (
                    <span key={token.offset} style={{ color: token.color }}>
                      {token.content}
                    </span>
                  ))
                : text}
            </code>
          </div>
        );
      })}
    </div>
  );
});

export function FileReadResult({
  excerpt,
  workspaceRoot,
}: {
  readonly excerpt: FileReadExcerpt;
  readonly workspaceRoot: string | undefined;
}) {
  const gt = useGT();
  const [expanded, setExpanded] = useState(false);
  const bodyId = useId();
  const count = excerpt.lines.length;
  const more = count > FILE_READ_PREVIEW_LINES;
  const shown =
    !expanded && more
      ? { ...excerpt, lines: excerpt.lines.slice(0, FILE_READ_PREVIEW_LINES) }
      : excerpt;
  const { attachViewport, highlighted } = useFileReadHighlighting(shown);
  const lineStart = excerpt.startLine;
  const lineEnd = lineStart === null ? null : lineStart + shown.lines.length - 1;
  const isSingleLine = lineStart === lineEnd;
  const chunkSize = FILE_READ_HIGHLIGHT_CHUNK_SIZE;
  const chunkCount = Math.ceil(shown.lines.length / chunkSize);
  return (
    <section className={cn(fileToolResultFrameClassName, fileToolResultTextClassName)}>
      <div className="flex min-w-0 items-center gap-2 border-b border-border/60 px-2.5 py-1">
        <SharedTooltipTrigger
          render={<span className="min-w-0 flex-1" />}
          label={excerpt.path}
          variant="path"
        >
          <FileToolResultPath
            path={formatWorkspaceRelativePath(excerpt.path, workspaceRoot)}
            keepFileName
          />
        </SharedTooltipTrigger>
        {lineStart !== null && lineEnd !== null && excerpt.totalLines !== undefined ? (
          <span className="shrink-0 font-sans text-xs text-muted-foreground tabular-nums">
            {gt`Lines ${{ lineStart }}–${{ lineEnd }} of ${{ total: excerpt.totalLines }}`}
          </span>
        ) : lineStart !== null && lineEnd !== null ? (
          <span className="shrink-0 text-muted-foreground tabular-nums">
            <span aria-hidden>{isSingleLine ? `L${lineStart}` : `L${lineStart}-${lineEnd}`}</span>
            <span className="sr-only">
              {isSingleLine ? gt`Line ${{ lineStart }}` : gt`Lines ${{ lineStart }}–${{ lineEnd }}`}
            </span>
          </span>
        ) : null}
        <MessageCopyButton
          text={excerpt.lines.join("\n")}
          label={gt`Copy excerpt`}
          size="icon-xs"
          variant="ghost"
        />
      </div>
      <div
        id={bodyId}
        ref={attachViewport}
        role="region"
        aria-label={gt`File contents`}
        tabIndex={0}
        dir="ltr"
        className={cn(
          "cursor-text rounded-b-md px-2.5 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          shown.lines.length > 32 && "max-h-64 overflow-auto overscroll-contain",
        )}
      >
        <div className={lineStart === null ? "grid grid-cols-1" : fileToolResultGridClassName}>
          {Array.from({ length: chunkCount }, (_, index) => (
            <FileReadCodeChunk
              key={index}
              source={shown.lines}
              start={index * chunkSize}
              lineStart={lineStart}
              highlighted={highlighted?.[index]}
            />
          ))}
        </div>
      </div>
      {more ? (
        <div className="border-t border-border/60 px-2.5 py-1.5 font-sans text-xs">
          <InlineButton
            tone="muted"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? gt`Show fewer lines` : gt`Show all ${{ count }} returned lines`}
          </InlineButton>
        </div>
      ) : null}
      {excerpt.note ? (
        <p className="wrap-anywhere whitespace-pre-wrap border-t border-border/60 px-2.5 py-1.5 text-muted-foreground">
          {excerpt.note}
        </p>
      ) : null}
    </section>
  );
}
