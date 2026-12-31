import { useAtomValue } from "@effect/atom-react";
import { commandDisplayText } from "@novnski/client-runtime/work-log/command-label";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import {
  activityFailedCount,
  activityMessagePreview,
  activityStepCount,
  activityStepPresentation,
  type ThreadActivityMessage,
  type ThreadActivityRow,
  type ThreadActivityStep,
  type ThreadActivityStepKind,
  type ThreadActivityTurn,
} from "@novnski/client-runtime/work-log/thread-activity";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import {
  ArrowDownIcon,
  BotIcon,
  BrainIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  FilePenLineIcon,
  FileTextIcon,
  LayersIcon,
  ListTodoIcon,
  Minimize2Icon,
  SearchIcon,
  TerminalIcon,
  WrenchIcon,
  type AcvilaIcon,
} from "@novnski/icons";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { msg, T, useGT, useMessages } from "gt-react";
import { useLayoutEffect, useRef, useState } from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { observeResize } from "~/lib/observeResize";
import { tickTextContent } from "~/lib/tickTextContent";
import { cn } from "~/lib/utils";
import { environmentThreadDetails } from "~/state/threads";
import { textDirection } from "~/textDirection";
import { formatDayAwareTimestamp } from "../../timestampFormat";
import { TypingDots } from "../TypingDots";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ChatMarkdownAssetImage } from "./ChatMarkdownMedia";
import { CommandOutputPanel, useCommandOutputStreaming } from "./CommandOutputPanel";
import type { ExpandedImagePreview } from "./ExpandedImagePreview";
import { formatWorkingTimerNow } from "./TimelineWorkGroupRows.logic";
import { V2ItemInspector } from "./V2ItemInspector";

const STEP_ICONS: Record<ThreadActivityStepKind, AcvilaIcon> = {
  reasoning: BrainIcon,
  command: TerminalIcon,
  edit: FilePenLineIcon,
  read: FileTextIcon,
  search: SearchIcon,
  subagent: BotIcon,
  error: CircleAlertIcon,
  compaction: Minimize2Icon,
  todo: ListTodoIcon,
  tool: WrenchIcon,
};

export interface ActivityFeedContext {
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onOpenRelatedThread?: ((id: ScopedThreadRef["threadId"]) => void) | undefined;
  readonly onRevealItem?: ((itemId: string) => void) | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}

type ActivityRowProps = ActivityFeedContext & {
  readonly active: boolean;
  readonly streams: boolean;
};

const ROW_CLASS_NAME =
  "group/row flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1 text-left text-chrome outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 pointer-coarse:min-h-11";

function RowIcon(props: { readonly icon: AcvilaIcon; readonly tone?: "failed" | "live" }) {
  const Icon = props.icon;
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5",
        props.tone === "failed"
          ? "bg-destructive/10 text-destructive"
          : props.tone === "live"
            ? "bg-primary/12 text-primary"
            : "bg-muted text-muted-foreground",
      )}
    >
      <Icon />
    </span>
  );
}

function RowChevron({ expanded }: { readonly expanded: boolean }) {
  return (
    <ChevronRightIcon
      aria-hidden
      className={cn(
        "size-3 shrink-0 text-muted-foreground transition-opacity",
        expanded
          ? "rotate-90"
          : "opacity-0 group-hover/row:opacity-100 group-focus-visible/row:opacity-100 pointer-coarse:opacity-60",
      )}
    />
  );
}

/** What a running message or thought says so far, as one plain line. */
function StreamedPreview(props: {
  readonly threadRef: ScopedThreadRef;
  readonly id: string;
  readonly reasoning: boolean;
}) {
  const m = useMessages();
  const text = useAtomValue(
    props.reasoning
      ? environmentThreadDetails.reasoningTextAtom(props.threadRef, props.id)
      : environmentThreadDetails.assistantMessageTextAtom(props.threadRef, props.id),
  );
  if (text) return activityMessagePreview(text);
  return props.reasoning ? m(msg("Thinking")) : null;
}

/** Something said during the turn. The chat holds the full message, so this one leads there. */
function ActivityMessage({
  message,
  threadRef,
  onRevealItem,
}: Pick<ActivityFeedContext, "threadRef" | "onRevealItem"> & {
  readonly message: ThreadActivityMessage;
}) {
  const gt = useGT();
  const preview = message.streaming ? null : activityMessagePreview(message.text);
  const bubble = cn(
    "my-1.5 flex w-fit max-w-[92%] flex-col rounded-2xl px-3 py-1.5 text-left text-chrome",
    message.user
      ? "ms-auto rounded-br-md bg-primary text-primary-foreground"
      : "rounded-bl-md bg-foreground/7 text-foreground",
  );
  const body =
    preview === null ? (
      <>
        <span className="line-clamp-3 wrap-anywhere" dir="auto">
          <StreamedPreview threadRef={threadRef} id={message.id} reasoning={false} />
        </span>
        <span className="flex h-5 items-center text-muted-foreground">
          <TypingDots small />
        </span>
      </>
    ) : (
      <span className="line-clamp-3 wrap-anywhere" dir={textDirection(preview)}>
        {preview}
      </span>
    );
  return onRevealItem ? (
    <SharedTooltipTrigger
      label={gt`Show in chat`}
      render={
        <button
          type="button"
          onClick={() => onRevealItem(message.id)}
          className={cn(
            bubble,
            "cursor-pointer outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          )}
        />
      }
    >
      {body}
    </SharedTooltipTrigger>
  ) : (
    <div className={bubble}>{body}</div>
  );
}

function ActivityStepRow(props: ActivityRowProps & { readonly step: ThreadActivityStep }) {
  const { step, threadRef, workspaceRoot, onImageExpand, onOpenRelatedThread } = props;
  const [expanded, setExpanded] = useState(false);
  const { running, streamingThought, detail, streamOutput, output } = activityStepPresentation(
    step,
    props.active,
    false,
    props.streams,
  );
  const { childThreadId } = step;
  const openSubagent =
    step.kind === "subagent" && childThreadId !== undefined && onOpenRelatedThread
      ? () => onOpenRelatedThread(childThreadId)
      : null;
  const viewedImage =
    step.viewedImagePath === undefined
      ? null
      : resolveViewedImageAsset(step.viewedImagePath, {
          threadId: threadRef.threadId,
          workspaceRoot,
        });
  const { item } = step.projectedItem;
  const command = item.type === "command_execution";
  const unnamedCommand = command && step.label === commandDisplayText(item.input);

  return (
    <div
      data-activity-step={step.kind}
      data-running={running || undefined}
      className={cn("min-w-0 rounded-xl", (running || expanded) && "bg-muted/50")}
    >
      <button
        type="button"
        aria-expanded={openSubagent ? undefined : expanded}
        onClick={openSubagent ?? (() => setExpanded(!expanded))}
        className={ROW_CLASS_NAME}
      >
        <RowIcon
          icon={STEP_ICONS[step.kind]}
          {...(step.failed
            ? { tone: "failed" as const }
            : running
              ? { tone: "live" as const }
              : null)}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            dir={command ? "ltr" : "auto"}
            className={cn(
              streamingThought ? "line-clamp-3 wrap-anywhere" : "truncate",
              unnamedCommand && "font-mono text-xs/5",
              step.failed
                ? "text-destructive-foreground"
                : running || expanded
                  ? "text-foreground"
                  : "text-foreground/80 group-hover/row:text-foreground",
            )}
          >
            {streamingThought ? (
              <StreamedPreview threadRef={threadRef} id={step.id} reasoning />
            ) : (
              step.label
            )}
          </span>
          {!expanded && detail && command ? (
            <span dir="ltr" className="truncate font-mono text-2xs/4 text-muted-foreground">
              {detail}
            </span>
          ) : null}
        </span>
        {running ? (
          <span className="text-primary">
            <TypingDots small />
          </span>
        ) : (
          <RowChevron expanded={expanded} />
        )}
      </button>
      {viewedImage ? (
        <div className="ps-10.5 pe-2 pb-2">
          <ChatMarkdownAssetImage
            environmentId={threadRef.environmentId}
            resource={viewedImage.resource}
            pending={running}
            alt={viewedImage.alt}
            srcFragment={viewedImage.srcFragment}
            knownSize={step.viewedImageDimensions}
            workspaceRoot={workspaceRoot}
            maxHeightRem={7}
            unavailableAs="nothing"
            onImageExpand={onImageExpand}
          />
        </div>
      ) : null}
      {!expanded && (streamOutput || output) ? (
        <div dir="ltr" className="min-w-0 px-2 pb-2 font-mono text-xs">
          <div className="overflow-hidden rounded-lg bg-background px-2 py-1.5">
            {output ? (
              <pre className="max-h-16 overflow-auto whitespace-pre-wrap">{output}</pre>
            ) : (
              <CommandOutputPanel
                environmentId={threadRef.environmentId}
                threadId={step.sourceThreadId}
                itemId={step.itemId}
                resizable="compact"
              />
            )}
          </div>
        </div>
      ) : null}
      {expanded ? (
        <div className="min-w-0 overflow-x-auto px-2 pt-1 pb-2 text-xs wrap-anywhere">
          {streamingThought ? (
            <StreamedPreview threadRef={threadRef} id={step.id} reasoning />
          ) : (
            <V2ItemInspector
              projectedItem={step.projectedItem}
              environmentId={threadRef.environmentId}
              cwd={workspaceRoot}
              workspaceRoot={workspaceRoot}
              onImageExpand={onImageExpand}
              rowLabel={command ? undefined : step.label}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

function ActivityRow({ row, ...props }: ActivityRowProps & { readonly row: ThreadActivityRow }) {
  const [expanded, setExpanded] = useState(false);
  if (row.kind === "message")
    return (
      <ActivityMessage
        message={row}
        threadRef={props.threadRef}
        onRevealItem={props.onRevealItem}
      />
    );
  if (row.kind !== "group") return <ActivityStepRow {...props} step={row} />;
  return (
    <div className={cn("rounded-xl", expanded && "bg-muted/30")}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className={ROW_CLASS_NAME}
      >
        <RowIcon icon={LayersIcon} />
        <span className="min-w-0 flex-1 truncate text-muted-foreground group-hover/row:text-foreground">
          {row.label}
        </span>
        <RowChevron expanded={expanded} />
      </button>
      {expanded
        ? row.steps.map((step) => <ActivityStepRow key={step.id} {...props} step={step} />)
        : null}
    </div>
  );
}

function ActivityTurnCard({
  turn,
  defaultOpen,
  ...props
}: ActivityFeedContext & {
  readonly turn: ThreadActivityTurn;
  readonly defaultOpen: boolean;
  readonly streams: boolean;
}) {
  const m = useMessages();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? defaultOpen;
  const startedAt = formatDayAwareTimestamp(
    turn.startedAt,
    timestampFormat,
    undefined,
    undefined,
    m,
  );
  return (
    <section
      data-activity-turn-run={turn.runId ?? turn.key}
      className="min-w-0 rounded-2xl border border-border/70 bg-card"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpen(!expanded)}
        className={cn(
          "group/turn flex w-full cursor-pointer items-start gap-2 rounded-2xl bg-card px-3.5 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70",
          expanded && "sticky top-0 z-10 rounded-b-none border-b border-border/50",
        )}
      >
        <span className="min-w-0 flex-1">
          <span
            className="line-clamp-2 text-chrome font-medium wrap-anywhere text-foreground"
            dir={turn.title ? textDirection(turn.title) : undefined}
          >
            {turn.title || startedAt}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs/4 text-muted-foreground tabular-nums *:not-last:after:ms-1.5 *:not-last:after:font-normal *:not-last:after:text-muted-foreground *:not-last:after:content-['·']">
            {turn.active ? (
              <span className="font-medium text-primary">{m(msg("Live"))}</span>
            ) : turn.title ? (
              <span>{startedAt}</span>
            ) : null}
            {turn.stepCount > 0 ? <span>{activityStepCount(turn.stepCount, m)}</span> : null}
            {turn.active ? (
              <span
                ref={tickTextContent(
                  () => formatWorkingTimerNow(turn.startedAt, props.threadRef.environmentId, m),
                  true,
                )}
              />
            ) : turn.durationMs !== null ? (
              <span>{formatDuration(turn.durationMs, m)}</span>
            ) : null}
            {turn.failedCount > 0 ? (
              <span className="text-destructive-foreground">
                {activityFailedCount(turn.failedCount, m)}
              </span>
            ) : null}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "mt-0.5 size-4 shrink-0 text-muted-foreground/70 transition-transform group-hover/turn:text-foreground motion-reduce:transition-none",
            expanded && "rotate-180",
          )}
        />
      </button>
      {expanded ? (
        <div className="flex min-w-0 flex-col p-1.5">
          {turn.rows.map((row) => (
            <ActivityRow key={row.id} row={row} active={turn.active} {...props} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function ActivityFeed({
  turns,
  focusedRunId,
  working,
  ...props
}: ActivityFeedContext & {
  readonly turns: readonly ThreadActivityTurn[];
  readonly focusedRunId: ThreadActivityTurn["runId"];
  readonly working: boolean;
}) {
  const m = useMessages();
  const streams = useCommandOutputStreaming(props.threadRef.environmentId);
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const [historyId] = useState(() =>
    turns.some((turn) => turn.runId === focusedRunId && turn.active) ? null : focusedRunId,
  );
  const historical = historyId ? turns.find((turn) => turn.runId === historyId) : undefined;
  const target = historical ?? turns.at(-1);
  const historyKey = historical?.key;
  const jump = () => {
    const viewport = feed.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
    following.current = true;
    setAway(false);
  };

  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- preserve a reader's scroll position while streamed text, images and command output resize the feed
  useLayoutEffect(() => {
    const list = feed.current;
    const viewport = list?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    if (!list || !viewport) return;
    const sync = () => {
      following.current = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 16;
      setAway(!following.current);
    };
    const follow = () => {
      if (following.current) viewport.scrollTop = viewport.scrollHeight;
      else sync();
    };
    if (historyKey) {
      const card = list.querySelector<HTMLElement>(
        `[data-activity-turn-run="${CSS.escape(String(focusedRunId))}"]`,
      );
      card?.querySelector("button")?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "start" });
      sync();
    } else {
      follow();
    }
    const stop = observeResize([list, viewport], follow);
    viewport.addEventListener("scroll", sync);
    return () => {
      stop();
      viewport.removeEventListener("scroll", sync);
    };
  }, [historyKey, focusedRunId]);

  return (
    <div
      ref={feed}
      className="relative flex min-w-0 flex-col gap-2"
      onClickCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('button[aria-expanded="false"]') &&
          !event.target.closest("[data-running]")
        )
          following.current = false;
      }}
    >
      {!working && (
        <h4 className="sr-only">
          <T>What the agent did</T>
        </h4>
      )}
      {turns.map((turn) => (
        <ActivityTurnCard
          key={turn.key}
          turn={turn}
          defaultOpen={turn === target || turn.active}
          streams={streams}
          {...props}
        />
      ))}
      {working && !turns.some((turn) => turn.active) ? (
        <p className="flex items-center gap-2.5 p-2 text-chrome text-muted-foreground">
          <TypingDots small />
          {m(msg("Working…"))}
        </p>
      ) : null}
      {away ? (
        <div className="sticky bottom-3 z-10 flex h-0 justify-center">
          <div className="-translate-y-9 rounded-full shadow-md">
            <Button size="sm-pill" variant="titlebar" onClick={jump}>
              <ArrowDownIcon />
              {m(msg("Jump to latest"))}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
