import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@novnski/client-runtime/environment";
import { thrownErrorMessage } from "@novnski/client-runtime/errors";
import { sideThreadKindOf } from "@novnski/client-runtime/side-thread";
import { formatSubagentDisplayTitle } from "@novnski/client-runtime/state/subagent-display";
import { selectLatestSubagentsByChildThread } from "@novnski/client-runtime/state/thread-relationships";
import {
  agentConversationTitle,
  normalizeSubagentStatus,
  reconcileProjectedSubagentWithShell,
  resolveSubagentProviderInstanceId,
} from "@novnski/client-runtime/state/thread-subagents";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@novnski/client-runtime/state/runtime";
import { AuthOrchestrationOperateScope } from "@novnski/contracts/auth";
import type { RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { isOrchestrationV2WorkActive } from "@novnski/contracts/orchestrationV2";
import { threadContextRecord } from "@novnski/shared/composerContextReferences";
import { deriveSubagentElapsedMs } from "@novnski/shared/orchestrationTiming";
import { T, useGT, useMessages } from "gt-react";
import {
  ActivityIcon,
  ArrowLeftIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  SquareIcon,
  Trash2Icon,
  XIcon,
} from "@novnski/icons";
import { useEffect, useState, type ReactNode } from "react";

import { useClosedViewStore } from "../../closedViewStore";
import { useComposerDraftStore } from "../../composerDraftStore";
import { ComposerHandleContext } from "../../composerHandleContext";
import { useClientSettings } from "../../hooks/useSettings";
import { closeRightPanel } from "../../lib/closeRightPanel";
import { releaseComposerDraftUploads } from "../../lib/composerDraftUploads";
import type { SideChatParentPanel } from "../../lib/sideChatPane";
import { requestWorkspaceContentFocus } from "../../lib/workspaceFocus";
import { readLocalApi } from "../../localApi";
import {
  hostRightPanel,
  rightPanelHostRef,
  type ThreadSurface,
  useRightPanelStore,
} from "../../rightPanelStore";
import { useQuietThreadProjection, useQuietThreadShell } from "../../state/entities";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useEnvironmentScope } from "../../state/session";
import { useEnvironmentShellStatus } from "../../state/shell";
import { threadEnvironment, useEnvironmentThread } from "../../state/threads";
import {
  isThreadRouteSnapshotAuthoritative,
  resolveThreadRouteRenderState,
} from "../../threadRoutes";
import { useOpenThreadFamily, useThreadLoadFailure } from "../ThreadRouteView";
import { useAtomCommand } from "../../state/use-atom-command";
import { useThreadPopout } from "../../threadPopoutStore";
import { textDirection } from "../../textDirection";
import ChatView from "../ChatView";
import { PoppedOutThreadState } from "../ThreadPopoutHost";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { AgentElapsed } from "./AgentElapsed";
import { BackgroundThreadContext } from "./backgroundThread";
import type { ExpandedImagePreview } from "./ExpandedImagePreview";
import { ThreadActivityPanel } from "./ThreadActivityPanel";
import { revealTimelineItem } from "./timelineRevealStore";
import { threadRelationshipStatusLabel } from "./ThreadRelationshipIcon";
import { EnvironmentSubagentAvatar } from "./V2LifecycleRow";
import { closeThreadFindIn } from "./threadFindStore";
import {
  projectionToTimingSource,
  resolvePanelSubagentStopTarget,
  toSubagentElapsedInput,
} from "./threadSubagentsPanel.logic";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export function SubagentPaneHeader(props: {
  readonly title: string;
  readonly context?: ReactNode;
  readonly leading?: ReactNode;
  readonly assignment?: string | undefined;
  readonly status?: ReactNode;
  readonly trailing?: ReactNode;
  readonly onBackToSubagents?: (() => void) | undefined;
  readonly onOpenInMainView?: (() => void) | undefined;
  readonly onClose?: (() => void) | undefined;
}) {
  const gt = useGT();
  return (
    <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border/60 px-2 py-1.5">
      {props.onBackToSubagents ? (
        <SharedTooltipTrigger
          render={
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={gt`Back to subagents`}
              onClick={props.onBackToSubagents}
            >
              <ArrowLeftIcon />
            </Button>
          }
          label={gt`Back to subagents`}
          side="bottom"
        />
      ) : null}
      {props.leading}
      <div className="min-w-0 flex-1">
        <Popover>
          <PopoverTrigger
            render={
              <button
                type="button"
                className="flex max-w-full cursor-pointer items-center gap-1 rounded-md text-start text-sm font-medium hover:text-info-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              />
            }
          >
            <span className="truncate" dir={textDirection(props.title)}>
              {agentConversationTitle(props.title)}
            </span>
            <ChevronDownIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          </PopoverTrigger>
          <PopoverPopup width="md" padding="compact" align="start">
            <div className="flex max-h-80 flex-col gap-2 overflow-auto text-sm wrap-anywhere">
              <strong dir={textDirection(props.title)}>{props.title}</strong>
              {props.assignment && props.assignment !== props.title ? (
                <p dir="auto" className="whitespace-pre-wrap text-muted-foreground">
                  {props.assignment}
                </p>
              ) : null}
              {props.context}
            </div>
          </PopoverPopup>
        </Popover>
        {props.status}
      </div>
      {props.trailing}
      {props.onOpenInMainView ? (
        <SharedTooltipTrigger
          render={
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={gt`Open in main view`}
              onClick={props.onOpenInMainView}
            >
              <ArrowUpRightIcon />
            </Button>
          }
          label={gt`Open in main view`}
          side="bottom"
        />
      ) : null}
      {props.onClose ? (
        <Button variant="ghost-muted" size="icon-xs" aria-label={gt`Close`} onClick={props.onClose}>
          <XIcon />
        </Button>
      ) : null}
    </div>
  );
}

/**
 * A side chat or a subagent as a tab: the thread's own chat, which decides its bottom, the
 * composer or the read-only bar, as it does on the main screen.
 */
export default function SideThreadPane(props: {
  /** The thread whose panel shows the tab. */
  readonly parentRef: ScopedThreadRef;
  readonly surface: ThreadSurface;
  readonly parentPanel: SideChatParentPanel;
  readonly workspaceRoot?: string | undefined;
  readonly onOpenRelatedThread?: ((id: ScopedThreadRef["threadId"]) => void) | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
  readonly onClose: () => void;
  readonly onBackToSubagents?: (() => void) | undefined;
  readonly onOpenInMainView?: (() => void) | undefined;
}) {
  const { parentRef, surface } = props;
  const { threadId } = surface;
  const gt = useGT();
  const m = useMessages();
  const threadRef = scopeThreadRef(parentRef.environmentId, threadId);
  const poppedOut = useThreadPopout(threadRef) !== undefined;
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- registers the parent panel as host in the panel store, and closes this side chat's find with its pane
  useEffect(() => {
    // A popped-out thread is not shown here, so its panel actions stay its own.
    if (poppedOut) return;
    const ref = scopeThreadRef(parentRef.environmentId, threadId);
    const unhost = hostRightPanel(ref, parentRef);
    return () => {
      unhost();
      // Crossing the sheet breakpoint remounts the pane in the same commit, which re-hosts it.
      queueMicrotask(() => {
        if (rightPanelHostRef(ref) === ref) closeThreadFindIn(scopedThreadKey(ref));
      });
    };
  }, [parentRef, poppedOut, threadId]);
  const shell = useQuietThreadShell(threadRef);
  const parentTitle = useQuietThreadShell(parentRef)?.title;
  const bootstrapComplete = isThreadRouteSnapshotAuthoritative(
    useEnvironmentShellStatus(parentRef.environmentId),
  );
  const [activityView, setActivityView] = useState<{
    readonly open: boolean;
    readonly tab: "activity" | "library";
    readonly focusedRunId: RunId | null;
    readonly focusSequence: number;
  }>({ open: false, tab: "activity", focusedRunId: null, focusSequence: 0 });
  const openEmbeddedActivity = (runId?: RunId | null, tab: "activity" | "library" = "activity") => {
    setActivityView((current) => ({
      open: true,
      tab,
      focusedRunId: runId ?? null,
      focusSequence: current.focusSequence + 1,
    }));
  };
  const toggleActivityView = () => {
    setActivityView((current) =>
      current.open
        ? { ...current, open: false }
        : {
            open: true,
            tab: "activity",
            focusedRunId: null,
            focusSequence: current.focusSequence + 1,
          },
    );
  };
  const embeddedParentPanel: SideChatParentPanel = {
    ...props.parentPanel,
    openActivity: openEmbeddedActivity,
  };
  // The shell can leave an idle subagent out, so its own detail says whether it still exists;
  // also keep the detail subscription live while Activity replaces ChatView in this pane.
  const unlistedDetail = useEnvironmentThread(
    shell === null || activityView.open ? parentRef.environmentId : null,
    shell === null || activityView.open ? threadId : null,
  );
  useOpenThreadFamily(threadRef, bootstrapComplete && shell === null);
  const renderState = resolveThreadRouteRenderState({
    bootstrapComplete,
    serverThreadExists: shell !== null,
    serverThreadDeleted: shell?.deletedAt != null,
    unlistedThreadDetail: unlistedDetail,
    draftThreadExists: false,
  });
  const loadFailure = useThreadLoadFailure(
    shell === null ? threadRef : null,
    renderState,
    unlistedDetail.error,
  );
  const projection = useQuietThreadProjection(threadRef)?.projection;
  const thread = shell ?? projection?.thread ?? null;
  // `EnvironmentThreadShell` omits `creationSource`; read the underlying wire shell or projection thread.
  const threadMeta = shell?.source ?? projection?.thread ?? null;
  const ownerParentId = thread?.lineage.parentThreadId ?? null;
  const ownerParentRef =
    ownerParentId !== null && ownerParentId !== threadId
      ? scopeThreadRef(parentRef.environmentId, ownerParentId)
      : parentRef;
  const ownerParentProjection = useQuietThreadProjection(ownerParentRef)?.projection;
  // A tab opens for side chats and subagents only, so an unloaded one is still one of them.
  const kind = sideThreadKindOf(threadMeta) ?? "subagent";
  const isSideChat = kind === "side-chat";
  const canOperate = useEnvironmentScope(parentRef.environmentId, AuthOrchestrationOperateScope);
  const canOperateWorkflow = useAtomValue(
    orchestrationEnvironment.stopWorkflow.permissionAtom(parentRef.environmentId),
  );
  const deleteThread = useAtomCommand(threadEnvironment.delete, { reportFailure: false });
  const interruptTurn = useAtomCommand(threadEnvironment.interruptTurn, { reportFailure: false });
  const stopWorkflowCommand = useAtomCommand(orchestrationEnvironment.stopWorkflow, {
    reportFailure: false,
  });
  const confirmThreadDelete = useClientSettings((settings) => settings.confirmThreadDelete);
  const [deleting, setDeleting] = useState(false);
  const [stopping, setStopping] = useState(false);
  // Closing an unused side chat deletes it, which would leave the link unreadable.
  const canAddToChat = shell !== null && shell.latestUserMessageAt !== null;
  const addToChat = () => {
    if (!canAddToChat) return;
    useComposerDraftStore
      .getState()
      .addThreadContexts(parentRef, [threadContextRecord(threadRef, shell.title)], {
        insertAtCaret: false,
      });
  };

  const deleteSideChat = async () => {
    if (!canOperate || shell === null || deleting) return;
    if (confirmThreadDelete) {
      const api = readLocalApi();
      if (!api) return;
      const confirmed = await settlePromise(() =>
        api.dialogs.confirm(
          [
            gt`Delete side chat "${{ title: shell.title }}"?`,
            gt`This permanently clears its conversation history.`,
          ].join("\n"),
          { variant: "destructive", confirmLabel: gt`Delete side chat` },
        ),
      );
      if (confirmed._tag === "Failure" || !confirmed.value) return;
    }
    setDeleting(true);
    const result = await deleteThread({
      environmentId: parentRef.environmentId,
      input: { threadId },
    });
    setDeleting(false);
    if (result._tag === "Success") {
      releaseComposerDraftUploads(threadRef);
      useComposerDraftStore.getState().clearDraftThread(threadRef);
      useRightPanelStore.getState().closeSurface(parentRef, surface.id);
      useClosedViewStore.getState().forget({ kind: "panel-tab", threadRef: parentRef, surface });
    } else if (!isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt`Could not delete the side chat`,
        description: thrownErrorMessage(error, m),
      });
    }
  };

  const matchedSubagent = isSideChat
    ? undefined
    : selectLatestSubagentsByChildThread(ownerParentProjection?.subagents ?? []).get(threadId);
  const timingSource = shell?.source ?? projectionToTimingSource(projection);
  const reconciledSubagent =
    matchedSubagent === undefined
      ? null
      : reconcileProjectedSubagentWithShell(matchedSubagent, timingSource);
  const subagentStatus = isSideChat
    ? null
    : reconciledSubagent !== null
      ? normalizeSubagentStatus(reconciledSubagent.status)
      : timingSource !== null
        ? normalizeSubagentStatus(
            timingSource.activityRunStatus ??
              (timingSource.status === "queued" ? "pending" : timingSource.status),
          )
        : null;
  const subagentRunning = subagentStatus !== null && isOrchestrationV2WorkActive(subagentStatus);
  const subagentProviderInstanceId = isSideChat
    ? undefined
    : (thread?.modelSelection.instanceId ??
      resolveSubagentProviderInstanceId(matchedSubagent, thread));
  const stopTarget = isSideChat
    ? null
    : resolvePanelSubagentStopTarget({
        subagent: matchedSubagent,
        childThreadId: threadId,
        childThread: threadMeta,
        active: subagentRunning,
        canOperate,
        canOperateWorkflow,
      });

  const stopSubagent = async () => {
    if (stopTarget === null || stopping) return;
    setStopping(true);
    const result =
      stopTarget.kind === "workflow"
        ? await stopWorkflowCommand({
            environmentId: parentRef.environmentId,
            input: stopTarget.input,
          })
        : await interruptTurn({ environmentId: parentRef.environmentId, input: stopTarget.input });
    setStopping(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title:
          stopTarget.kind === "workflow"
            ? gt`Could not stop workflow`
            : gt`Could not stop subagent`,
      });
    }
  };

  const subagentTiming =
    subagentStatus === null
      ? null
      : toSubagentElapsedInput({
          status: subagentStatus,
          startedAt:
            reconciledSubagent !== null
              ? reconciledSubagent.startedAt
              : (timingSource?.activityRunStartedAt ?? timingSource?.latestRunStartedAt ?? null),
          completedAt: subagentRunning
            ? null
            : reconciledSubagent !== null
              ? reconciledSubagent.completedAt
              : (timingSource?.latestRunCompletedAt ?? null),
        });
  const showSubagentElapsed =
    subagentTiming !== null && deriveSubagentElapsedMs(subagentTiming, 0) !== null;

  const title =
    thread === null
      ? isSideChat
        ? gt`Side chat`
        : gt`Subagent`
      : isSideChat
        ? thread.title
        : formatSubagentDisplayTitle(thread.title);

  const context = parentTitle ? (
    <div className="flex min-w-0 items-center gap-1.5 px-3 pt-1.5 text-xs text-muted-foreground">
      <span className="shrink-0">{isSideChat ? gt`Side chat` : gt`Subagent`}</span>
      <span aria-hidden>·</span>
      <button
        type="button"
        onClick={(event) => {
          const doc = event.currentTarget.ownerDocument;
          closeRightPanel(parentRef, surface);
          requestWorkspaceContentFocus(doc);
        }}
        dir={textDirection(parentTitle)}
        aria-label={gt`Return to ${{ title: parentTitle }}`}
        className="truncate rounded-sm hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <bdi>{parentTitle}</bdi>
      </button>
    </div>
  ) : null;

  return (
    <div
      data-side-chat-pane={threadId}
      data-testid="side-thread-pane"
      className="flex h-full min-h-0 flex-col"
    >
      {isSideChat ? context : null}
      {isSideChat ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border pr-1 pl-3">
          <h2 className="min-w-0 flex-1 truncate text-xs font-medium" dir={textDirection(title)}>
            {title}
          </h2>
          {thread !== null ? (
            <SharedTooltipTrigger
              render={
                <Button
                  variant={activityView.open ? "secondary" : "ghost"}
                  size="icon-xs"
                  aria-label={activityView.open ? gt`Back to chat` : gt`Activity`}
                  aria-pressed={activityView.open}
                  onClick={toggleActivityView}
                >
                  <ActivityIcon />
                </Button>
              }
              label={activityView.open ? gt`Back to chat` : gt`Activity`}
              side="bottom"
            />
          ) : null}
          <SharedTooltipTrigger
            render={
              <Button
                variant="ghost"
                size="xs"
                aria-disabled={!canAddToChat || undefined}
                onClick={addToChat}
              >
                <T>Add to chat</T>
              </Button>
            }
            label={
              canAddToChat
                ? gt`Adds this side chat to the main thread's next message.`
                : gt`Available after the first message.`
            }
            side="bottom"
          />
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={gt`Delete side chat`}
            disabled={!canOperate || shell === null || deleting}
            onClick={() => void deleteSideChat()}
          >
            <Trash2Icon />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={gt`Close side chat`}
            onClick={props.onClose}
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <SubagentPaneHeader
          title={title}
          context={context}
          onBackToSubagents={props.onBackToSubagents}
          onOpenInMainView={thread !== null ? props.onOpenInMainView : undefined}
          onClose={props.onClose}
          leading={
            <EnvironmentSubagentAvatar
              environmentId={parentRef.environmentId}
              providerInstanceId={subagentProviderInstanceId}
              driver={matchedSubagent?.driver}
              status={subagentStatus ?? undefined}
              size="md"
            />
          }
          assignment={matchedSubagent?.prompt}
          status={
            subagentStatus !== null ? (
              <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <span
                  className={
                    subagentRunning
                      ? "text-info-foreground"
                      : subagentStatus === "failed"
                        ? "text-destructive"
                        : undefined
                  }
                >
                  {threadRelationshipStatusLabel(subagentStatus, m)}
                </span>
                {showSubagentElapsed && subagentTiming !== null ? (
                  <>
                    <span aria-hidden>·</span>
                    <AgentElapsed agent={subagentTiming} compact />
                  </>
                ) : null}
              </span>
            ) : null
          }
          trailing={
            <>
              {thread !== null ? (
                <SharedTooltipTrigger
                  render={
                    <Button
                      variant={activityView.open ? "secondary" : "ghost-muted"}
                      size="xs"
                      aria-pressed={activityView.open}
                      onClick={toggleActivityView}
                    >
                      <ActivityIcon aria-hidden />
                      <T>Activity</T>
                    </Button>
                  }
                  label={activityView.open ? gt`Back to chat` : gt`Activity`}
                  side="bottom"
                />
              ) : null}
              {stopTarget !== null ? (
                <SharedTooltipTrigger
                  render={
                    <Button
                      variant="ghost-muted"
                      size="icon-xs"
                      aria-label={
                        stopTarget.kind === "workflow"
                          ? gt`Stop entire workflow`
                          : gt`Stop subagent`
                      }
                      disabled={stopping}
                      onClick={() => void stopSubagent()}
                    >
                      {stopping ? (
                        <Spinner size="xs" />
                      ) : (
                        <SquareIcon className="size-3 fill-current text-destructive" />
                      )}
                    </Button>
                  }
                  label={
                    stopTarget.kind === "workflow" ? (
                      <T>Stop entire workflow</T>
                    ) : (
                      <T>Stop subagent</T>
                    )
                  }
                  side="bottom"
                />
              ) : null}
            </>
          }
        />
      )}
      {renderState === "missing" ? (
        <p className="p-3 text-xs text-muted-foreground">
          {isSideChat ? (
            <T>This side chat was deleted.</T>
          ) : (
            <T>This thread is no longer available.</T>
          )}
        </p>
      ) : loadFailure !== null && thread === null ? (
        <p className="p-3 text-xs text-muted-foreground">
          <T>Could not load this thread</T>
        </p>
      ) : (renderState === "loading" || renderState === "failed") &&
        thread === null ? null : poppedOut ? (
        <PoppedOutThreadState threadRef={threadRef} />
      ) : activityView.open ? (
        <div className="min-h-0 flex-1">
          <ThreadActivityPanel
            key={scopedThreadKey(threadRef)}
            threadRef={threadRef}
            workspaceRoot={thread?.worktreePath ?? props.workspaceRoot}
            onOpenRelatedThread={props.onOpenRelatedThread}
            onRevealItem={(itemId) => {
              setActivityView((current) => ({ ...current, open: false }));
              revealTimelineItem(scopedThreadKey(threadRef), itemId);
            }}
            onImageExpand={props.onImageExpand}
            embedded={{
              initialTab: activityView.tab,
              focusedRunId: activityView.focusedRunId,
              focusSequence: activityView.focusSequence,
            }}
          />
        </div>
      ) : (
        <BackgroundThreadContext value>
          <ComposerHandleContext value={null}>
            <ChatView
              environmentId={parentRef.environmentId}
              threadId={threadId}
              routeKind="server"
              embedded={embeddedParentPanel}
            />
          </ComposerHandleContext>
        </BackgroundThreadContext>
      )}
    </div>
  );
}
