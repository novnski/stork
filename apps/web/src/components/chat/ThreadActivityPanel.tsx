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
import { useEffect, useRef, useState } from "react";

import { useChatActivityHighlightStore } from "~/chatActivityHighlightStore";
import { cn } from "~/lib/utils";
import { useRightPanelStore } from "~/rightPanelStore";
import { useQuietThreadShell, useThreadProjection } from "~/state/entities";
import { useEnvironmentProvidersIgnoringCheckedAt } from "~/state/environments";
import { textDirection } from "~/textDirection";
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
    failed ? "text-destructive" : active ? "text-info" : "text-muted-foreground",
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
      className={cn("rounded-lg transition-colors", isActive ? "bg-info/10" : "hover:bg-accent/50")}
    >
      <button
        type="button"
        onClick={() => {
          if (canOpenSubagent && step.childThreadId) {
            useRightPanelStore.getState().openThread(threadRef, step.childThreadId);
            return;
          }
          setExpanded((value) => !value);
        }}
        className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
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
        <div className="px-7 pb-2">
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
        <div className="mx-2 mb-2 rounded-md border border-border/70 bg-background/80 p-2 text-xs">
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
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const { turn, threadRef, workspaceRoot, highlighted, onImageExpand } = props;
  const gt = useGT();
  const m = useMessages();
  const [collapsed, setCollapsed] = useState(false);
  const setHoveredRunId = useChatActivityHighlightStore((state) => state.setHoveredRunId);
  const durationText = turn.durationMs !== null ? formatDuration(turn.durationMs, m) : null;

  return (
    <section
      data-activity-turn-run={turn.runId ?? turn.key}
      onMouseEnter={() => setHoveredRunId(turn.runId)}
      onMouseLeave={() => setHoveredRunId(null)}
      className={cn(
        "rounded-xl border bg-background/80 transition-colors",
        highlighted
          ? "border-info/70 ring-1 ring-info/30"
          : turn.failedCount > 0
            ? "border-destructive/40"
            : "border-border/75",
      )}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-t-xl px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <span>
              {turn.active ? (
                <T>
                  Turn <Var>{turn.turnNumber}</Var> · Live
                </T>
              ) : (
                <T>
                  Turn <Var>{turn.turnNumber}</Var>
                </T>
              )}
            </span>
            {turn.active ? <span className="size-1.5 rounded-full bg-info" aria-hidden /> : null}
          </div>
          {turn.promptPreview ? (
            <p
              dir={textDirection(turn.promptPreview)}
              className="mt-0.5 truncate text-2xs text-muted-foreground"
            >
              {turn.promptPreview}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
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
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const { threadRef, workspaceRoot, onImageExpand } = props;
  const gt = useGT();
  const m = useMessages();
  const thread = useThreadProjection(threadRef);
  const shell = useQuietThreadShell(threadRef);
  const providersByEnvironment = useEnvironmentProvidersIgnoringCheckedAt();
  const providers = providersByEnvironment.get(threadRef.environmentId);
  const hoveredRunId = useChatActivityHighlightStore((state) => state.hoveredRunId);
  const focusedRunId = useChatActivityHighlightStore((state) => state.focusedRunId);
  const activeTab = useChatActivityHighlightStore((state) => state.activeTab);
  const setActiveTab = useChatActivityHighlightStore((state) => state.setActiveTab);
  const listContainerRef = useRef<HTMLDivElement>(null);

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
    if (!focusedRunId || activeTab !== "activity") return;
    const container = listContainerRef.current;
    if (!container) return;
    const card = container.querySelector<HTMLElement>(
      `[data-activity-turn-run="${CSS.escape(focusedRunId)}"]`,
    );
    card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusedRunId, activeTab]);

  const highlightedRunId = hoveredRunId ?? focusedRunId;

  return (
    <div className="flex h-full min-h-0 flex-col bg-card/40">
      <div className="flex flex-col items-center gap-2 border-b border-border/70 px-4 py-3.5 text-center">
        <div className="flex size-10 items-center justify-center rounded-xl border border-border/80 bg-background shadow-xs">
          {provider ? (
            <ProviderInstanceIcon
              driverKind={provider.driver}
              displayName={provider.displayName ?? provider.driver}
              accentColor={provider.accentColor}
              acpRegistryIconUrl={provider.iconUrl}
              showBadge={false}
              iconClassName="size-5"
            />
          ) : (
            <ActivityIcon aria-hidden className="size-5 text-muted-foreground" />
          )}
        </div>
        {shell?.title ? (
          <h3
            dir={textDirection(shell.title)}
            className="line-clamp-1 max-w-full text-sm font-semibold text-foreground"
          >
            {shell.title}
          </h3>
        ) : null}
        <div
          role="tablist"
          aria-label={gt`Activity sections`}
          className="inline-flex items-center gap-0.5 rounded-full border border-border/80 bg-muted/70 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "activity"}
            onClick={() => setActiveTab("activity")}
            className={cn(
              "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
              activeTab === "activity"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <T>Activity</T>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "library"}
            onClick={() => setActiveTab("library")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors",
              activeTab === "library"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <T>Library</T>
            {activity.viewedImages.length + activity.sharedVisuals.length > 0 ? (
              <span className="text-2xs text-muted-foreground tabular-nums">
                {activity.viewedImages.length + activity.sharedVisuals.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div ref={listContainerRef} className="flex flex-col gap-2.5 p-3">
          {activeTab === "activity" ? (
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
              activity.turns.map((turn) => (
                <ActivityTurnCard
                  key={turn.key}
                  turn={turn}
                  threadRef={threadRef}
                  workspaceRoot={workspaceRoot}
                  highlighted={turn.runId !== null && highlightedRunId === turn.runId}
                  onImageExpand={onImageExpand}
                />
              ))
            )
          ) : (
            <>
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
                          className="flex flex-col gap-1.5 rounded-xl border border-border/75 bg-background/80 p-2"
                        >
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
                          <div className="min-w-0">
                            <p dir="ltr" className="truncate text-2xs font-medium text-foreground">
                              {entry.label}
                            </p>
                            <p className="text-2xs text-muted-foreground">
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
                        <span
                          dir={textDirection(visual.title)}
                          className="min-w-0 truncate font-medium text-foreground"
                        >
                          {visual.title}
                        </span>
                        <span className="shrink-0 text-2xs text-muted-foreground">
                          <T>
                            Turn <Var>{visual.turnNumber}</Var>
                          </T>
                        </span>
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
