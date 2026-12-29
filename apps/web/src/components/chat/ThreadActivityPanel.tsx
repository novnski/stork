import {
  deriveThreadActivity,
  type ThreadActivityStep,
  type ThreadActivityTurn,
} from "@novnski/client-runtime/work-log/thread-activity";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import {
  ActivityIcon,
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
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { use, useEffect, useRef, useState } from "react";

import {
  ActivityDetailsContext,
  useChatActivityHighlightStore,
} from "~/chatActivityHighlightStore";
import { cn } from "~/lib/utils";
import { LibraryHtmlRender } from "./HtmlRenderFrame";
import { useQuietThreadShell, useThreadProjection } from "~/state/entities";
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
    "mt-0.5 size-3.5 shrink-0",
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

function ActivityStepRow(props: {
  readonly step: ThreadActivityStep;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onOpenRelatedThread?: ((id: ScopedThreadRef["threadId"]) => void) | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const { step, threadRef, workspaceRoot, onImageExpand } = props;
  const [expanded, setExpanded] = useState(false);
  const isActive = step.status === "inProgress";
  const canOpenSubagent = step.kind === "subagent" && step.childThreadId !== undefined;
  const viewedImage =
    step.viewedImagePath !== undefined
      ? resolveViewedImageAsset(step.viewedImagePath, {
          threadId: threadRef.threadId,
          workspaceRoot,
        })
      : null;

  return (
    <div
      className={cn(
        "rounded-lg transition-colors",
        isActive ? "bg-primary/10" : "hover:bg-accent/50",
      )}
    >
      <button
        type="button"
        onClick={() => {
          if (canOpenSubagent && step.childThreadId) {
            props.onOpenRelatedThread?.(step.childThreadId);
            return;
          }
          setExpanded((value) => !value);
        }}
        className="flex w-full cursor-pointer items-start gap-2 rounded-xl px-2.5 py-2 text-left text-chrome outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <StepIcon kind={step.kind} failed={step.failed} active={isActive} />
        <span
          dir={textDirection(step.label)}
          className={cn(
            "min-w-0 flex-1 break-words leading-snug",
            step.failed
              ? "text-destructive"
              : isActive
                ? "font-medium text-foreground"
                : "text-muted-foreground",
          )}
        >
          {step.label}
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "mt-0.5 size-3 shrink-0 text-muted-foreground/70 motion-safe:transition-transform motion-safe:duration-150",
            expanded && !canOpenSubagent && "rotate-90",
          )}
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

      {expanded && !canOpenSubagent ? (
        <div className="mx-2 mb-2 rounded-md border border-border/70 bg-card p-2 text-xs">
          <V2ItemInspector
            projectedItem={step.projectedItem}
            environmentId={threadRef.environmentId}
            cwd={workspaceRoot}
            workspaceRoot={workspaceRoot}
            onImageExpand={onImageExpand}
            rowLabel={step.label}
          />
        </div>
      ) : null}
    </div>
  );
}

function ActivityTurnCard(props: {
  readonly turn: ThreadActivityTurn;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly highlighted: boolean;
  readonly latest: boolean;
  readonly onOpenRelatedThread?: ((id: ScopedThreadRef["threadId"]) => void) | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const { turn, threadRef, workspaceRoot, highlighted, onImageExpand } = props;
  const gt = useGT();
  const m = useMessages();
  const focus = useChatActivityHighlightStore((state) =>
    turn.runId !== null && state.focusedRunId === turn.runId ? state.focusSequence : 0,
  );
  const [collapsed, setCollapsed] = useState(!focus && !props.latest);
  const [previousFocus, setPreviousFocus] = useState(focus);
  if (focus !== previousFocus) {
    setPreviousFocus(focus);
    if (focus) setCollapsed(false);
  }

  const durationText = turn.durationMs !== null ? formatDuration(turn.durationMs, m) : null;

  return (
    <section
      data-activity-turn-run={turn.runId ?? turn.key}
      className={cn(
        "rounded-2xl border bg-card transition-colors",
        highlighted
          ? "border-primary/70 ring-1 ring-primary/30"
          : turn.failedCount > 0
            ? "border-destructive/40"
            : "border-border/75",
      )}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-2 px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70",
          collapsed
            ? "min-h-9 rounded-2xl py-1.5 hover:bg-accent/50 pointer-coarse:min-h-11"
            : "rounded-t-2xl py-3",
        )}
      >
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform",
            !collapsed && "rotate-90",
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            {turn.active ? (
              <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
            ) : null}
            <span
              dir={turn.promptPreview ? textDirection(turn.promptPreview) : undefined}
              className="line-clamp-2 [overflow-wrap:anywhere]"
            >
              {turn.promptPreview || (
                <T>
                  Turn <Var>{turn.turnNumber}</Var>
                </T>
              )}
            </span>
          </div>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {gt`${plural(
            { count: turn.stepCount },
            {
              one: part`${{ count: turn.stepCount }} step`,
              other: part`${{ count: turn.stepCount }} steps`,
            },
          )}`}
          {durationText ? ` · ${durationText}` : ""}
        </span>
      </button>

      {!collapsed ? (
        <div className="border-t border-border/60 p-1.5">
          {turn.steps.map((step) => (
            <ActivityStepRow
              key={step.id}
              step={step}
              onOpenRelatedThread={props.onOpenRelatedThread}
              threadRef={threadRef}
              workspaceRoot={workspaceRoot}
              onImageExpand={onImageExpand}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function ThreadActivityPanel(props: {
  readonly onRevealVisual?: ((id: string) => void) | undefined;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onOpenRelatedThread?: ((id: ScopedThreadRef["threadId"]) => void) | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const { threadRef, workspaceRoot, onImageExpand } = props;
  const gt = useGT();
  const m = useMessages();
  const thread = useThreadProjection(threadRef);
  const shell = useQuietThreadShell(threadRef);
  const providersByEnvironment = useEnvironmentProvidersIgnoringCheckedAt();
  const providers = providersByEnvironment.get(threadRef.environmentId);
  const details = use(ActivityDetailsContext);
  const focusSequence = useChatActivityHighlightStore((state) => state.focusSequence);
  const focusedRunId = useChatActivityHighlightStore((state) => state.focusedRunId);
  const activeTab = useChatActivityHighlightStore((state) =>
    state.activeTab === "details" && !details ? "activity" : state.activeTab,
  );
  const setActiveTab = useChatActivityHighlightStore((state) => state.setActiveTab);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const sections = [
    ...(details ? [{ id: "details" as const, label: <T>Details</T> }] : []),
    { id: "activity", label: <T>Activity</T> },
    { id: "library", label: <T>Library</T> },
  ] as const;

  const visibleTurnItems = thread?.projection.visibleTurnItems ?? [];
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

  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- scrolls the target turn card into view when the user clicks a chat turn's trace chip
  useEffect(() => {
    if (!focusSequence || !focusedRunId || activeTab !== "activity") return;
    const container = listContainerRef.current;
    if (!container) return;
    const card = container.querySelector<HTMLElement>(
      `[data-activity-turn-run="${CSS.escape(focusedRunId)}"]`,
    );
    card?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [focusedRunId, activeTab, focusSequence]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex shrink-0 flex-col items-center gap-3 px-4 pt-2 pb-3">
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

      <ScrollArea key={activeTab} scrollFade observeContent className="min-h-0 flex-1">
        <div
          ref={listContainerRef}
          className={cn(
            "flex flex-col px-4 pt-1 pb-6",
            activeTab === "activity" ? "gap-2" : "gap-3",
          )}
        >
          {activeTab === "details" ? (
            details
          ) : activeTab === "activity" ? (
            activity.turns.length === 0 ? (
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
                <h4 className="px-1 pt-1 text-chrome font-medium text-muted-foreground">
                  <T>What the agent did</T>
                </h4>
                {activity.turns.toReversed().map((turn, index) => (
                  <ActivityTurnCard
                    key={turn.key}
                    latest={index === 0 && focusedRunId === null}
                    turn={turn}
                    onOpenRelatedThread={props.onOpenRelatedThread}
                    threadRef={threadRef}
                    workspaceRoot={workspaceRoot}
                    highlighted={turn.runId !== null && focusedRunId === turn.runId}
                    onImageExpand={onImageExpand}
                  />
                ))}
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
