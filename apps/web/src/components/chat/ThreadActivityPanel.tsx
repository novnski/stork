import { useAtomValue } from "@effect/atom-react";
import {
  deriveThreadActivity,
  activityStepCount,
  activityStepPresentation,
  type ThreadActivityStep,
  type ThreadActivityMessage,
  type ThreadActivityRow,
  type ThreadActivityTurn,
} from "@novnski/client-runtime/work-log/thread-activity";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import type { RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import {
  ActivityIcon,
  ArrowDownIcon,
  BotIcon,
  BrainIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  FilePenLineIcon,
  FileTextIcon,
  ImageIcon,
  LayersIcon,
  Minimize2Icon,
  SearchIcon,
  TerminalIcon,
  WrenchIcon,
} from "@novnski/icons";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { use, useLayoutEffect, useRef, useState } from "react";

import {
  ActivityDetailsContext,
  useChatActivityHighlightStore,
} from "~/chatActivityHighlightStore";
import { observeResize } from "~/lib/observeResize";
import { tickTextContent } from "~/lib/tickTextContent";
import { environmentThreadDetails, threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { Button } from "../ui/button";
import { CommandOutputPanel, useCommandOutputStreaming } from "./CommandOutputPanel";
import { formatWorkingTimerNow } from "./TimelineWorkGroupRows.logic";
import { cn } from "~/lib/utils";
import { LibraryHtmlRender } from "./HtmlRenderFrame";
import { useQuietThreadShell, useThreadHistory } from "~/state/entities";
import { useEnvironmentProvidersIgnoringCheckedAt } from "~/state/environments";
import { textDirection } from "~/textDirection";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ScrollArea } from "../ui/scroll-area";
import { ChatMarkdownAssetImage } from "./ChatMarkdownMedia";
import type { ExpandedImagePreview } from "./ExpandedImagePreview";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { V2ItemInspector } from "./V2ItemInspector";

function StepIcon({
  kind,
  failed,
  active,
}: {
  readonly kind: ThreadActivityStep["kind"];
  readonly failed: boolean;
  readonly active: boolean;
}) {
  const className = cn(
    "size-3.5 shrink-0",
    failed
      ? "text-destructive"
      : active
        ? "text-(--chat-link-foreground)"
        : "text-muted-foreground",
  );
  switch (kind) {
    case "reasoning":
      return <BrainIcon aria-hidden className={className} />;
    case "command":
      return <TerminalIcon aria-hidden className={className} />;
    case "edit":
      return <FilePenLineIcon aria-hidden className={className} />;
    case "read":
      return <FileTextIcon aria-hidden className={className} />;
    case "search":
      return <SearchIcon aria-hidden className={className} />;
    case "subagent":
      return <BotIcon aria-hidden className={className} />;
    case "error":
      return <CircleAlertIcon aria-hidden className={className} />;
    case "compaction":
      return <Minimize2Icon aria-hidden className={className} />;
    case "todo":
      return <LayersIcon aria-hidden className={className} />;
    default:
      return <WrenchIcon aria-hidden className={className} />;
  }
}

interface ActivityProps {
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onOpenRelatedThread?: ((id: ScopedThreadRef["threadId"]) => void) | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}

function ActivityMessage({
  message,
  threadRef,
}: {
  readonly message: ThreadActivityMessage;
  readonly threadRef: ScopedThreadRef;
}) {
  const [expanded, setExpanded] = useState(false);
  const text = message.text;
  const bubble = cn(
    "my-2 w-fit max-w-[95%] rounded-2xl px-3 py-2 text-left text-chrome leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
    message.user
      ? "ms-auto rounded-br-sm bg-primary text-primary-foreground"
      : "rounded-bl-sm bg-card text-foreground",
  );
  if (message.streaming) {
    return (
      <div className={bubble} dir="auto">
        <StreamedText threadRef={threadRef} id={message.id} reasoning={false} />
      </div>
    );
  }
  if (text.length <= 240 && text.split("\n", 5).length < 5) {
    return (
      <div className={bubble} dir={textDirection(text)}>
        {text}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={cn(bubble, "block cursor-pointer")}
      aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      <span className={expanded ? "block" : "line-clamp-4"} dir={textDirection(text)}>
        {text}
      </span>
      <ChevronRightIcon
        aria-hidden
        className={cn("mt-1 size-3.5", expanded ? "-rotate-90" : "rotate-90")}
      />
    </button>
  );
}

function StreamedText(props: {
  readonly threadRef: ScopedThreadRef;
  readonly id: string;
  readonly reasoning: boolean;
}) {
  const text = useAtomValue(
    props.reasoning
      ? environmentThreadDetails.reasoningTextAtom(props.threadRef, props.id)
      : environmentThreadDetails.assistantMessageTextAtom(props.threadRef, props.id),
  );
  const m = useMessages();
  return text || m(msg("Thinking"));
}

function ActivityStepRow(
  props: ActivityProps & {
    readonly step: ThreadActivityStep;
    readonly active: boolean;
    readonly streams: boolean;
  },
) {
  const { step, threadRef, workspaceRoot, onImageExpand } = props;
  const [expanded, setExpanded] = useState(false);
  const {
    running: isActive,
    streamingThought,
    detail,
    streamOutput,
    output,
  } = activityStepPresentation(step, props.active, false, props.streams);
  const canOpenSubagent =
    step.kind === "subagent" && step.childThreadId !== undefined && !!props.onOpenRelatedThread;
  const viewedImage =
    step.viewedImagePath !== undefined
      ? resolveViewedImageAsset(step.viewedImagePath, {
          threadId: threadRef.threadId,
          workspaceRoot,
        })
      : null;
  const item = step.projectedItem.item;
  const command = item.type === "command_execution";

  return (
    <div
      data-activity-step={step.kind}
      data-running={isActive || undefined}
      className={cn(
        "min-w-0 rounded-xl",
        isActive && "my-1 bg-info/8 ring-1 ring-inset ring-info/20",
        expanded && !isActive && "my-1 bg-card",
      )}
    >
      <button
        type="button"
        aria-expanded={canOpenSubagent ? undefined : expanded}
        onClick={() => {
          if (canOpenSubagent && step.childThreadId) {
            props.onOpenRelatedThread?.(step.childThreadId);
            return;
          }
          setExpanded(!expanded);
        }}
        className="group/step flex min-h-8 w-full cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-chrome outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 pointer-coarse:min-h-11"
      >
        <span className="mt-0.5 flex h-4 items-center">
          <StepIcon kind={step.kind} failed={step.failed} active={isActive} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            dir={command ? "ltr" : "auto"}
            className={cn(
              "block leading-5",
              streamingThought && !expanded
                ? "whitespace-pre-wrap [overflow-wrap:anywhere]"
                : "truncate",
              step.failed
                ? "text-destructive"
                : isActive || expanded
                  ? "font-medium text-foreground"
                  : "text-muted-foreground group-hover/step:text-foreground",
            )}
          >
            {streamingThought && !expanded ? (
              <StreamedText threadRef={threadRef} id={step.id} reasoning />
            ) : (
              step.label
            )}
          </span>
          {!expanded && detail && command ? (
            <span
              dir="ltr"
              className="mt-0.5 block truncate font-mono text-xs text-muted-foreground"
            >
              {detail}
            </span>
          ) : null}
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn("mt-1 size-3 shrink-0 text-muted-foreground/60", expanded && "rotate-90")}
        />
      </button>
      {viewedImage ? (
        <div className="flex justify-center px-3 pb-3">
          <ChatMarkdownAssetImage
            environmentId={threadRef.environmentId}
            resource={viewedImage.resource}
            pending={isActive}
            alt={viewedImage.alt}
            srcFragment={viewedImage.srcFragment}
            knownSize={step.viewedImageDimensions}
            workspaceRoot={workspaceRoot}
            maxHeightRem={7}
            onImageExpand={onImageExpand}
          />
        </div>
      ) : null}
      {!expanded && (streamOutput || output) ? (
        <div
          dir="ltr"
          className="mx-2 mb-2 min-w-0 overflow-hidden rounded-lg bg-background/75 px-2 py-1.5 font-mono text-xs"
        >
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
      ) : null}
      {expanded && !canOpenSubagent ? (
        <div className="min-w-0 overflow-x-auto px-2.5 pb-2.5 text-xs [overflow-wrap:anywhere]">
          {streamingThought ? (
            <div className="whitespace-pre-wrap">
              <StreamedText threadRef={threadRef} id={step.id} reasoning />
            </div>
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

function ActivityRow({
  row,
  ...props
}: ActivityProps & {
  readonly row: ThreadActivityRow;
  readonly active: boolean;
  readonly streams: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (row.kind === "message") return <ActivityMessage message={row} threadRef={props.threadRef} />;
  if (row.kind !== "group") return <ActivityStepRow {...props} step={row} />;
  return (
    <div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-chrome text-muted-foreground hover:bg-accent/50 hover:text-foreground pointer-coarse:min-h-11"
      >
        <LayersIcon aria-hidden className="size-3.5" />
        {row.label}
        <ChevronRightIcon aria-hidden className={cn("size-3", expanded && "rotate-90")} />
      </button>
      {expanded ? (
        <div className="ms-4 border-s border-border ps-1">
          {row.steps.map((step) => (
            <ActivityStepRow key={step.id} {...props} step={step} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ActivityTurnCard({
  turn,
  defaultOpen,
  streams,
  ...props
}: ActivityProps & {
  readonly turn: ThreadActivityTurn;
  readonly defaultOpen: boolean;
  readonly streams: boolean;
}) {
  const m = useMessages();
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? defaultOpen;
  return (
    <section
      data-activity-turn-run={turn.runId ?? turn.key}
      className="min-w-0 border-b border-border/60 last:border-0"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpen(!expanded)}
        className={cn(
          "flex w-full cursor-pointer flex-col gap-1 rounded-lg bg-background px-2 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70",
          expanded && "sticky top-0 z-10 rounded-none border-b border-border/60",
        )}
      >
        <span className="flex w-full items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
          <ChevronRightIcon aria-hidden className={cn("size-3.5", expanded && "rotate-90")} />
          {turn.active ? (
            <span className="flex items-center gap-1.5 font-medium text-info">
              <span className="size-1.5 rounded-full bg-info" />
              {m(msg("Live"))}
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
            </span>
          ) : null}
          <span className={cn(turn.failedCount > 0 && !expanded && "text-destructive")}>
            {activityStepCount(turn.stepCount, m)}
          </span>
          {turn.active ? (
            <span
              className="ms-auto"
              ref={tickTextContent(
                () => formatWorkingTimerNow(turn.startedAt, props.threadRef.environmentId, m),
                true,
              )}
            />
          ) : turn.durationMs !== null ? (
            <span className="ms-auto">{formatDuration(turn.durationMs, m)}</span>
          ) : null}
        </span>
        <span
          className="w-full truncate text-chrome font-medium text-foreground"
          dir={turn.promptPreview ? textDirection(turn.promptPreview) : undefined}
        >
          {turn.promptPreview || (
            <T>
              Turn <Var>{turn.turnNumber}</Var>
            </T>
          )}
        </span>
      </button>
      {expanded ? (
        <div className="flex min-w-0 flex-col pb-2">
          {turn.rows.map((row) => (
            <ActivityRow key={row.id} row={row} streams={streams} active={turn.active} {...props} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ActivityFeed({
  turns,
  focusedRunId,
  working,
  ...props
}: ActivityProps & {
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
      className="relative min-w-0"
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
        <p className="p-2 text-chrome text-muted-foreground">{m(msg("Working…"))}</p>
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

export function ThreadActivityPanel(
  props: ActivityProps & {
    readonly onRevealVisual?: ((id: string) => void) | undefined;
    readonly embedded?:
      | {
          readonly initialTab?: "activity" | "library" | undefined;
          readonly focusedRunId?: RunId | null | undefined;
          readonly focusSequence?: number | undefined;
        }
      | undefined;
  },
) {
  const { threadRef, workspaceRoot, onImageExpand, embedded } = props;
  const gt = useGT();
  const m = useMessages();
  const visibleTurnItems = useAtomValue(
    environmentThreadDetails.isolatedTimelineVisibleTurnItemsAtom(threadRef),
  );
  const threadHistory = useThreadHistory(threadRef);
  const loadEarlierHistory = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    label: "load earlier thread history",
    reportFailure: false,
  });
  const shell = useQuietThreadShell(threadRef);
  const providersByEnvironment = useEnvironmentProvidersIgnoringCheckedAt();
  const providers = providersByEnvironment.get(threadRef.environmentId);
  const parentDetails = use(ActivityDetailsContext);
  const details = embedded ? null : parentDetails;
  const storeFocusSequence = useChatActivityHighlightStore((state) => state.focusSequence);
  const storeFocusedRunId = useChatActivityHighlightStore((state) => state.focusedRunId);
  const storeActiveTab = useChatActivityHighlightStore((state) =>
    state.activeTab === "details" && !details ? "activity" : state.activeTab,
  );
  const setStoreActiveTab = useChatActivityHighlightStore((state) => state.setActiveTab);
  const [embeddedTabState, setEmbeddedTabState] = useState<{
    readonly tab: "activity" | "library";
    readonly sequence: number;
  }>(() => ({
    tab: embedded?.initialTab ?? "activity",
    sequence: embedded?.focusSequence ?? 0,
  }));
  const embeddedSequence = embedded?.focusSequence ?? 0;
  if (embedded && embeddedTabState.sequence !== embeddedSequence) {
    setEmbeddedTabState({
      tab: embedded.initialTab ?? "activity",
      sequence: embeddedSequence,
    });
  }
  const focusSequence = embedded ? embeddedSequence : storeFocusSequence;
  const focusedRunId = embedded ? (embedded.focusedRunId ?? null) : storeFocusedRunId;
  const activeTab = embedded ? embeddedTabState.tab : storeActiveTab;
  const setActiveTab = (tab: "activity" | "library" | "details") => {
    if (embedded) {
      if (tab === "activity" || tab === "library") {
        setEmbeddedTabState((current) => ({ ...current, tab }));
      }
      return;
    }
    setStoreActiveTab(tab);
  };
  const sections = [
    ...(details ? [{ id: "details" as const, label: <T>Details</T> }] : []),
    { id: "activity", label: <T>Activity</T> },
    { id: "library", label: <T>Library</T> },
  ] as const;

  const activeRunId = shell?.source.activeRunId ?? null;
  const isWorking =
    activeRunId !== null ||
    shell?.source.status === "running" ||
    shell?.source.status === "starting";

  const activity = deriveThreadActivity(visibleTurnItems, {
    activeRunId,
    isWorking,
    workspaceRoot,
    resolve: m,
  });

  const provider =
    shell && providers
      ? (providers.find((entry) => entry.instanceId === shell.providerInstanceId) ?? null)
      : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex shrink-0 flex-col items-center gap-3 px-4 pt-2 pb-3">
        {embedded ? null : (
          <div className="flex min-w-0 max-w-full items-center gap-2">
            <div className="flex size-7 shrink-0 items-center justify-center text-foreground">
              {provider ? (
                <ProviderInstanceIcon
                  driverKind={provider.driver}
                  displayName={provider.displayName ?? provider.driver}
                  accentColor={provider.accentColor}
                  acpRegistryIconUrl={provider.iconUrl}
                  showBadge={false}
                  iconClassName="size-6"
                />
              ) : (
                <ActivityIcon aria-hidden className="size-5 text-muted-foreground" />
              )}
            </div>
            {shell?.title ? (
              <SharedTooltipTrigger
                label={
                  <span className="whitespace-normal [overflow-wrap:anywhere]">{shell.title}</span>
                }
                render={
                  <h3
                    dir={textDirection(shell.title)}
                    className="line-clamp-2 min-w-0 text-sm leading-snug font-medium [overflow-wrap:anywhere] text-foreground"
                  />
                }
              >
                {shell.title}
              </SharedTooltipTrigger>
            ) : null}
          </div>
        )}
        <div
          role="tablist"
          aria-label={gt`Activity sections`}
          className="flex w-full max-w-sm flex-wrap items-center justify-center gap-0.5 rounded-xl bg-muted/60 p-1"
        >
          {sections.map(({ id, label }, index) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => setActiveTab(id)}
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey) return;
                const count = sections.length;
                let target;
                switch (event.key) {
                  case "ArrowLeft":
                    target = (index + count - 1) % count;
                    break;
                  case "ArrowRight":
                    target = (index + 1) % count;
                    break;
                  case "Home":
                    target = 0;
                    break;
                  case "End":
                    target = count - 1;
                    break;
                  default:
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                const next = sections[target];
                if (next) setActiveTab(next.id);
                event.currentTarget.parentElement?.querySelectorAll("button")[target]?.focus();
              }}
              className={cn(
                "inline-flex min-h-7 flex-auto cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-chrome transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-9",
                activeTab === id
                  ? "bg-background font-medium text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ScrollArea
        key={activeTab}
        scrollFade={activeTab !== "activity"}
        observeContent
        className="min-h-0 flex-1"
      >
        <div
          className={cn(
            "flex flex-col px-4 pt-1 pb-6",
            activeTab === "activity" ? "gap-2" : "gap-3",
          )}
        >
          {activeTab === "details" ? (
            details
          ) : activeTab === "activity" ? (
            !isWorking && activity.turns.length === 0 && !threadHistory.hasMoreHistory ? (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/75 px-4 py-8 text-center">
                <ActivityIcon aria-hidden className="size-5 text-muted-foreground/70" />
                <p className="text-xs font-medium text-foreground">
                  <T>No activity yet</T>
                </p>
                <p className="text-xs text-muted-foreground">
                  <T>Tool calls, file reads, commands, and reasoning will appear here by turn.</T>
                </p>
              </div>
            ) : (
              <>
                {threadHistory.hasMoreHistory ? (
                  <div className="flex justify-center pb-1">
                    <Button
                      variant="ghost-muted"
                      size="xs"
                      disabled={threadHistory.loading}
                      onClick={() =>
                        void loadEarlierHistory({
                          environmentId: threadRef.environmentId,
                          input: { threadId: threadRef.threadId },
                        })
                      }
                    >
                      {threadHistory.loading ? gt`Loading earlier turns…` : gt`Load earlier turns`}
                    </Button>
                  </div>
                ) : null}
                <ActivityFeed
                  key={`${threadRef.environmentId}:${threadRef.threadId}:${focusSequence}`}
                  focusedRunId={focusedRunId}
                  turns={activity.turns}
                  working={isWorking}
                  onOpenRelatedThread={props.onOpenRelatedThread}
                  threadRef={threadRef}
                  workspaceRoot={workspaceRoot}
                  onImageExpand={onImageExpand}
                />
              </>
            )
          ) : (
            <>
              {activity.uploads.length > 0 && (
                <div className="space-y-2">
                  <p className="px-1 text-chrome text-muted-foreground">
                    <T>Attachments</T>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {activity.uploads.map((image) => (
                      <div
                        key={image.id}
                        className="min-w-0 rounded-xl border border-border/70 bg-card p-2"
                      >
                        <div className="flex h-28 items-center justify-center">
                          <ChatMarkdownAssetImage
                            environmentId={threadRef.environmentId}
                            resource={{
                              _tag: "attachment",
                              attachmentId: image.id,
                              fileName: image.name,
                              mimeType: image.mimeType,
                              disposition: "inline",
                            }}
                            alt={image.name}
                            maxHeightRem={7}
                            onImageExpand={onImageExpand}
                          />
                        </div>
                        <p className="mt-2 truncate text-xs">{image.name}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1 text-xs font-medium text-muted-foreground">
                  <span>
                    <T>Viewed by agent</T>
                  </span>
                  <span className="tabular-nums">{activity.viewedImages.length}</span>
                </div>
                {activity.viewedImages.length === 0 ? (
                  <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border/75 px-4 py-6 text-center">
                    <ImageIcon aria-hidden className="size-4 text-muted-foreground/70" />
                    <p className="text-xs text-muted-foreground">
                      <T>Images the agent reads or captures appear here.</T>
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {activity.viewedImages.map((entry) => {
                      const asset = resolveViewedImageAsset(entry.path, {
                        threadId: threadRef.threadId,
                        workspaceRoot,
                      });
                      if (!asset) return null;
                      return (
                        <div
                          key={entry.id}
                          className="flex flex-col gap-1.5 rounded-xl border border-border/75 bg-card p-2"
                        >
                          <div className="flex h-28 items-center justify-center">
                            <ChatMarkdownAssetImage
                              environmentId={threadRef.environmentId}
                              resource={asset.resource}
                              pending={entry.pending}
                              alt={asset.alt}
                              srcFragment={asset.srcFragment}
                              knownSize={entry.dimensions}
                              workspaceRoot={workspaceRoot}
                              maxHeightRem={7}
                              onImageExpand={onImageExpand}
                            />
                          </div>
                          <div className="min-w-0">
                            <p dir="ltr" className="truncate text-xs font-medium text-foreground">
                              {entry.label}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              <T>
                                Turn <Var>{entry.turnNumber}</Var>
                              </T>
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {activity.sharedVisuals.length > 0 ? (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between px-1 text-xs font-medium text-muted-foreground">
                    <span>
                      <T>Shared visuals</T>
                    </span>
                    <span className="tabular-nums">{activity.sharedVisuals.length}</span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {activity.sharedVisuals.map((visual) => (
                      <div
                        key={visual.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-background/80 px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            props.onRevealVisual?.(
                              visual.kind === "mcp-app" ? "mcp-app:" + visual.id : visual.id,
                            )
                          }
                          className="min-w-0 flex-1 cursor-pointer text-left hover:underline"
                        >
                          <span
                            className="block truncate text-chrome font-medium"
                            dir={textDirection(visual.title)}
                          >
                            {visual.title}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            <T>
                              Turn <Var>{visual.turnNumber}</Var>
                            </T>
                          </span>
                        </button>
                        {visual.kind === "html-render" ? (
                          <LibraryHtmlRender threadRef={threadRef} render={visual.render} />
                        ) : (
                          <ChevronRightIcon className="size-4" aria-hidden />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
