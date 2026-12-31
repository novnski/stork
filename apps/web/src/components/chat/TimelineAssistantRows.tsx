import { ReadAloudButton, toastReadAloudError } from "./ReadAloudButton";
import {
  clearReadAloudHover,
  hoverReadAloudWord,
  jumpReadAloudOnClick,
  readAloudHighlightRoot,
} from "../../speech/readAloudHighlight";
import { shouldPreserveAssistantLineBreaks } from "@novnski/shared/assistantInsights";
import { MessageId, type RunId, type TurnItemId } from "@novnski/contracts/baseSchemas";
import { canForkProjectedAssistantItem } from "@novnski/client-runtime/state/thread-workflows";
import {
  agentDelegateWorktrees,
  agentWorkingDirectories,
} from "@novnski/client-runtime/workspace-basename-lookup";
import { T, useGT, useMessages } from "gt-react";
import { use, useState, type ReactNode } from "react";
import { type ChatMessage } from "../../types";
import ChatMarkdown from "../ChatMarkdown";
import { ActivityIcon, GitForkIcon, LayoutGridIcon, ReplyIcon } from "@novnski/icons";
import { captureAssistantMessageOpening } from "~/lib/assistantTextSelection";
import { responseContextRecord } from "~/lib/composerContextRecords";
import { Button } from "../ui/button";
import { ProposedPlanCard } from "./ProposedPlanCard";
import { ThreadFindTimelineContext } from "./ThreadFindProvider";
import { HtmlRenderFrame } from "./HtmlRenderFrame";
import { McpAppFrame } from "./McpAppFrame";
import { readResponseSubagents, useAssistantMessageText } from "../../state/entities";
import { MessageCopyButton } from "./MessageCopyButton";
import { AssistantCitationSource } from "./AssistantCitationSource";
import { resolveAssistantMessageCopyState } from "./MessagesTimeline.logic";
import { cn } from "~/lib/utils";
import {
  formatChatTimestampTooltip,
  formatDayAwareTimestamp,
  formatShortTimestamp,
} from "../../timestampFormat";
import { readEnvironmentThreadsWithFamily, readThreadTurnItems } from "../../state/entities";
import { useV2ItemSupport } from "../../state/v2ItemSupport";
import { TurnReceipt } from "./TurnReceipt";
import { TimelineRowCtx, TimelineRowActivityCtx, type TimelineRow } from "./timelineRowContext";
import {
  agentBubbleCornerClassName,
  MESSAGE_HEADING_LEVEL,
  MessageAuthorHeading,
} from "./TimelineRowParts";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

function hasWideContent(text: string) {
  return /(^|\n)(?:\s*(?:```|~~~|\|)|.*\|.*\n\s*:?-{3}|!\[)/u.test(text);
}

// Actions with no room beside a bubble show in its corner on hover: a line of their own would hold
// the gap to the next bubble open.
const BUBBLE_ACTIONS_CLASS_NAME =
  "pointer-fine:absolute pointer-fine:end-2 pointer-fine:bottom-1.5 pointer-fine:mt-0 pointer-fine:rounded-full pointer-fine:border pointer-fine:border-border pointer-fine:bg-popover pointer-fine:px-2 pointer-fine:shadow-sm";
const NARROW_BUBBLE_ACTIONS_CLASS_NAME =
  "pointer-fine:@max-[52rem]:absolute pointer-fine:@max-[52rem]:end-2 pointer-fine:@max-[52rem]:bottom-1.5 pointer-fine:@max-[52rem]:mb-0 pointer-fine:@max-[52rem]:rounded-full pointer-fine:@max-[52rem]:border pointer-fine:@max-[52rem]:border-border pointer-fine:@max-[52rem]:bg-popover pointer-fine:@max-[52rem]:px-2 pointer-fine:@max-[52rem]:shadow-sm";

export function AssistantTimelineRow({ row }: { row: Extract<TimelineRow, { kind: "message" }> }) {
  const ctx = use(TimelineRowCtx);
  const gt = useGT();
  // The timeline holds a streaming message's row while only its text grows.
  const liveText = useAssistantMessageText(
    row.message.streaming ? ctx.threadRef : null,
    row.projectedItem?.item.id,
  );
  const text = liveText ?? row.message.text;
  const readAloudId = `${ctx.routeThreadKey}:${row.message.id}`;
  const emptyResponse = !row.message.streaming && text.trim().length === 0;
  const messageText = emptyResponse && !row.suppressEmptyResponse ? gt`(empty response)` : text;
  const wideContent = hasWideContent(text);
  const useBubbleCard = ctx.chatMode === true && (!emptyResponse || !row.suppressEmptyResponse);
  // In a narrow chat a longer reply leaves no room for its actions beside it.
  const fillsLane = useBubbleCard && text.length > 56;

  return (
    <>
      <div
        className={cn(
          "relative min-w-0",
          fillsLane && "@max-[52rem]:w-fit @max-[52rem]:max-w-full",
          !ctx.chatMode && "px-1 py-0.5",
          useBubbleCard && !wideContent && "flex flex-wrap items-end",
        )}
      >
        <MessageAuthorHeading>Acvila</MessageAuthorHeading>
        <div
          data-thread-find-text="true"
          className={cn(
            useBubbleCard &&
              cn(
                "chat-response w-fit shrink-0 min-w-0 chat-bubble px-4 py-3 leading-relaxed",
                agentBubbleCornerClassName(row),
              ),
            useBubbleCard &&
              (wideContent
                ? "w-full max-w-full"
                : "max-w-[min(100%,35rem)] [overflow-wrap:anywhere]"),
          )}
          ref={readAloudHighlightRoot(readAloudId)}
          onMouseMove={(event) => hoverReadAloudWord(readAloudId, event.nativeEvent)}
          onMouseLeave={() => clearReadAloudHover(readAloudId)}
          onClick={(event) => {
            const reading = jumpReadAloudOnClick(readAloudId, text, event.nativeEvent);
            if (reading)
              void reading.then(() => toastReadAloudError(readAloudId, gt`Could not read aloud`));
          }}
        >
          <AssistantCitationSource
            messageId={row.message.id}
            {...(ctx.threadRef ? { threadRef: ctx.threadRef } : {})}
            itemKey={row.id}
            request={ctx.citationRequest}
            listRef={ctx.listRef}
          >
            <ChatMarkdown
              text={messageText}
              // Adding offsets only at completion replaces static list HTML and clears selections.
              speechOffsets={ctx.readAloudEnabled && !emptyResponse}
              renderInsights
              previewMarkdownFences
              cwd={ctx.markdownCwd}
              agentDirectories={() => {
                const { threadRef, markdownCwd } = ctx;
                const reply = row.projectedItem;
                if (!threadRef || !reply || !markdownCwd) return [];
                const items = readThreadTurnItems(threadRef);
                const visited = agentWorkingDirectories(items, reply, markdownCwd);
                return [
                  () => visited,
                  async () =>
                    agentDelegateWorktrees(
                      items,
                      reply,
                      [markdownCwd, ...visited],
                      await readEnvironmentThreadsWithFamily(
                        threadRef.environmentId,
                        reply.sourceThreadId,
                      ),
                    ),
                ];
              }}
              threadRef={ctx.threadRef ?? undefined}
              isStreaming={Boolean(row.message.streaming)}
              streamingId={row.message.id}
              lineBreaks={shouldPreserveAssistantLineBreaks(messageText)}
              skills={ctx.skills}
              headingLevelOffset={MESSAGE_HEADING_LEVEL}
              onUseArtifactTemplate={ctx.onUseArtifactTemplate}
              onRunShellCommand={ctx.onRunShellCommand}
              onImageExpand={ctx.onImageExpand}
              mediaSizes={row.message.mediaSizes}
            />
          </AssistantCitationSource>
          {row.receipt ? <TurnReceipt receipt={row.receipt} /> : null}
        </div>
        {!row.showAssistantMeta &&
        !row.assistantMetaBelow &&
        row.projectedItem?.item.status === "interrupted" ? (
          <div className="mt-1.5 flex">
            <AssistantStatusBadge status="interrupted" />
          </div>
        ) : null}
        {row.showAssistantMeta ? (
          <AssistantMessageMeta
            className={cn(
              "mt-1",
              useBubbleCard &&
                (wideContent
                  ? BUBBLE_ACTIONS_CLASS_NAME
                  : row.projectedItem?.item.status === "completed" && [
                      "max-w-full shrink-0 ps-2 pointer-fine:mt-0 pointer-fine:mb-1.5",
                      fillsLane && NARROW_BUBBLE_ACTIONS_CLASS_NAME,
                    ]),
            )}
            projectedItem={row.projectedItem}
            message={row.message}
            showCopyButton={row.showAssistantCopyButton}
            copyStreaming={row.assistantCopyStreaming}
            activityRunId={row.activityRunId}
          />
        ) : null}
      </div>
    </>
  );
}

/** A phone Home Screen widget an agent saved; only the mobile app can place it. */
export function HomeWidgetTimelineRow() {
  return (
    <div className="mx-1 flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-sm">
      <LayoutGridIcon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="font-medium">
          <T>Home Screen widget</T>
        </p>
        <p className="text-muted-foreground text-xs">
          <T>
            Home Screen widgets aren't supported on this platform. The next version of the Acvila
            phone app can add this widget.
          </T>
        </p>
      </div>
    </div>
  );
}

/** Text an agent sent with `send_to_user`, shown as its own words. */
export function SentMessageTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "sent-message" }>;
}) {
  const ctx = use(TimelineRowCtx);
  const wideContent = hasWideContent(row.text);

  return (
    <div
      className={cn("relative min-w-0", ctx.chatMode && !wideContent && "flex flex-wrap items-end")}
    >
      <div
        className={cn(
          "min-w-0",
          ctx.chatMode
            ? "chat-response w-fit shrink-0 max-w-[min(100%,35rem)] rounded-3xl border border-border/60 bg-card px-3.5 py-2 [overflow-wrap:anywhere]"
            : "px-1 py-0.5",
        )}
      >
        <MessageAuthorHeading>Acvila</MessageAuthorHeading>
        {/* Sent messages have no message id; citations name their turn item instead. */}
        <AssistantCitationSource
          messageId={MessageId.make(row.id)}
          {...(ctx.threadRef ? { threadRef: ctx.threadRef } : {})}
          itemKey={row.id}
          request={ctx.citationRequest}
          listRef={ctx.listRef}
        >
          <ChatMarkdown
            text={row.text}
            previewMarkdownFences
            cwd={ctx.markdownCwd}
            threadRef={ctx.threadRef ?? undefined}
            lineBreaks={shouldPreserveAssistantLineBreaks(row.text)}
            skills={ctx.skills}
            headingLevelOffset={MESSAGE_HEADING_LEVEL}
            onUseArtifactTemplate={ctx.onUseArtifactTemplate}
            onRunShellCommand={ctx.onRunShellCommand}
            onImageExpand={ctx.onImageExpand}
          />
        </AssistantCitationSource>
      </div>
      {ctx.chatMode && row.text.trim() ? (
        <MessageActions
          className={cn(
            "mt-1",
            !wideContent && "max-w-full shrink-0 ps-2 pointer-fine:mb-1.5 pointer-fine:mt-0",
          )}
          activityRunId={row.activityRunId}
          timestamp={row.createdAt}
        >
          <MessageCopyButton text={row.text} size="icon-sm" variant="ghost" />
        </MessageActions>
      ) : null}
    </div>
  );
}

function AssistantForkButton({
  projectedItem,
}: {
  readonly projectedItem: NonNullable<Extract<TimelineRow, { kind: "message" }>["projectedItem"]>;
}) {
  const ctx = use(TimelineRowCtx);
  const gt = useGT();
  const [busy, setBusy] = useState(false);
  const support = useV2ItemSupport({
    environmentId: ctx.activeThreadEnvironmentId,
    sourceThreadId: projectedItem.sourceThreadId,
    sourceItemId: projectedItem.sourceItemId,
  });
  const canFork = canForkProjectedAssistantItem({
    projectedItem,
    capabilities: support.providerSession?.capabilities,
  });

  const onForkFromRun = ctx.onForkFromRun;
  if (!canFork || onForkFromRun === undefined || projectedItem.item.runId === null) return null;
  const runId = projectedItem.item.runId;

  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onForkFromRun({ sourceThreadId: projectedItem.sourceThreadId, runId }).finally(
              () => setBusy(false),
            );
          }}
          aria-label={gt`Fork from this response`}
        />
      }
      label={
        <>
          <T>Fork from this response</T>
        </>
      }
    >
      <GitForkIcon className="size-3.5" />
    </SharedTooltipTrigger>
  );
}

export function AssistantMetaTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "assistant-meta" }>;
}) {
  return (
    <div className="px-1">
      <AssistantMessageMeta
        className="mt-0.5"
        projectedItem={row.projectedItem}
        message={row.message}
        showCopyButton={row.showAssistantCopyButton}
        copyStreaming={row.assistantCopyStreaming}
        alwaysVisible
      />
    </div>
  );
}

function AssistantMessageMeta({
  className,
  projectedItem,
  message,
  showCopyButton,
  copyStreaming,
  activityRunId,
  alwaysVisible = false,
}: {
  className?: string;
  projectedItem?: Extract<TimelineRow, { kind: "message" }>["projectedItem"];
  message: ChatMessage;
  showCopyButton: boolean;
  copyStreaming: boolean;
  activityRunId?: RunId | null | undefined;
  alwaysVisible?: boolean;
}) {
  const ctx = use(TimelineRowCtx);
  return (
    <MessageActions
      className={className}
      activityRunId={activityRunId}
      timestamp={message.streaming ? null : ctx.chatMode ? message.createdAt : message.updatedAt}
      alwaysVisible={alwaysVisible}
    >
      {projectedItem && projectedItem.item.status !== "completed" ? (
        <AssistantStatusBadge status={projectedItem.item.status} />
      ) : null}
      <AssistantCopyButton
        message={message}
        showCopyButton={showCopyButton}
        streaming={copyStreaming}
      />
      {projectedItem?.item.type === "assistant_message" ? (
        <AssistantForkButton projectedItem={projectedItem} />
      ) : null}
      {!message.streaming && projectedItem ? (
        <AssistantReplyButton message={message} itemId={projectedItem.sourceItemId} />
      ) : null}
      {!copyStreaming && message.text?.trim() && (
        <ReadAloudButton
          id={`${ctx.routeThreadKey}:${message.id}`}
          text={message.text}
          environmentId={ctx.activeThreadEnvironmentId}
          windowsDrivePaths={ctx.windowsDrivePaths}
        />
      )}
    </MessageActions>
  );
}

function MessageActions({
  children,
  activityRunId,
  timestamp,
  alwaysVisible = false,
  className,
}: {
  children: ReactNode;
  activityRunId?: RunId | null | undefined;
  timestamp: string | null;
  alwaysVisible?: boolean;
  className?: string | undefined;
}) {
  const ctx = use(TimelineRowCtx);
  const gt = useGT();
  const m = useMessages();
  return (
    <div
      data-message-actions=""
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-xs tabular-nums transition-opacity duration-150",
        ctx.chatMode &&
          "pointer-events-none gap-0.5 pointer-coarse:pointer-events-auto focus-within:pointer-events-auto group-hover/assistant:pointer-events-auto",
        alwaysVisible && !ctx.chatMode
          ? "opacity-100"
          : "opacity-0 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/assistant:opacity-100 has-[[aria-describedby]]:opacity-100",
        className,
      )}
    >
      {activityRunId !== undefined && ctx.onOpenActivity ? (
        <SharedTooltipTrigger
          label={gt`Activity`}
          render={
            <Button
              type="button"
              size="icon-sm"
              variant="ghost-muted"
              aria-label={gt`Activity`}
              onClick={() => ctx.onOpenActivity?.(activityRunId, "activity")}
            />
          }
        >
          <ActivityIcon aria-hidden className="size-3.5" />
        </SharedTooltipTrigger>
      ) : null}
      {children}
      {timestamp ? (
        <SharedTooltipTrigger
          render={
            <time
              dateTime={timestamp}
              className="ms-1 shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums"
            />
          }
          label={formatChatTimestampTooltip(timestamp, ctx.timestampFormat, m)}
        >
          {ctx.chatMode
            ? formatShortTimestamp(timestamp, ctx.timestampFormat)
            : formatDayAwareTimestamp(timestamp, ctx.timestampFormat, undefined, undefined, m)}
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
}

function AssistantReplyButton({ message, itemId }: { message: ChatMessage; itemId: TurnItemId }) {
  const ctx = use(TimelineRowCtx);
  const gt = useGT();
  const { threadRef, onReplyToResponse } = ctx;
  if (!threadRef || !onReplyToResponse || !message.text.trim()) return null;

  const reply = (ownerDocument: Document) => {
    // The meta row can sit below trailing tool rows, so the message may be virtualized away.
    const source = [
      ...ownerDocument.querySelectorAll<HTMLElement>("[data-assistant-citation-source]"),
    ].find(
      (element) =>
        element.dataset.assistantCitationSource === message.id &&
        element.dataset.assistantCitationThread === threadRef.threadId &&
        element.dataset.assistantCitationEnvironment === threadRef.environmentId,
    );
    const opening = captureAssistantMessageOpening(source ?? null, message.text);
    if (!opening) return;
    onReplyToResponse(
      responseContextRecord({
        citation: { version: 1, ...threadRef, messageId: message.id, ...opening },
        itemId,
        subagents: readResponseSubagents(threadRef, itemId),
      }),
    );
  };

  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          size="icon-sm"
          variant="ghost-muted"
          onClick={(event) => reply(event.currentTarget.ownerDocument)}
          aria-label={gt`Reply to this response`}
        />
      }
      label={
        <>
          <T>Reply to this response</T>
        </>
      }
    >
      <ReplyIcon className="size-3.5" />
    </SharedTooltipTrigger>
  );
}

function AssistantStatusBadge({ status }: { status: string }) {
  return (
    <span className="rounded-full border border-border/70 px-1.5 py-0.5 font-mono text-3xs text-muted-foreground">
      {status}
    </span>
  );
}

function AssistantCopyButton({
  message,
  showCopyButton,
  streaming,
}: {
  message: ChatMessage;
  showCopyButton: boolean;
  streaming: boolean;
}) {
  const assistantCopyState = resolveAssistantMessageCopyState({
    text: message.text ?? null,
    showCopyButton,
    streaming,
  });

  if (!assistantCopyState.visible) {
    return null;
  }

  return <MessageCopyButton text={assistantCopyState.text ?? ""} size="icon-sm" variant="ghost" />;
}

export function ProposedPlanTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "proposed-plan" }>;
}) {
  const ctx = use(TimelineRowCtx);

  return (
    <div className="min-w-0 px-1 py-0.5">
      <ProposedPlanCard
        planMarkdown={row.proposedPlan.planMarkdown}
        environmentId={ctx.activeThreadEnvironmentId}
        threadRef={ctx.threadRef ?? undefined}
        cwd={ctx.markdownCwd}
        workspaceRoot={ctx.workspaceRoot}
        findActive={ctx.findActive}
        citationSource={{
          messageId: MessageId.make(row.id),
          ...(ctx.threadRef ? { threadRef: ctx.threadRef } : {}),
          itemKey: row.id,
          request: ctx.citationRequest,
          listRef: ctx.listRef,
        }}
      />
    </div>
  );
}

export function HtmlRenderTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "html-render" }>;
}) {
  const ctx = use(TimelineRowCtx);
  const active = use(ThreadFindTimelineContext)?.activeFindMatch?.entryId === row.id;
  const { onAppFullscreenChange } = ctx;
  const onFullscreenChange = (fullscreen: boolean) => onAppFullscreenChange(row.id, fullscreen);

  if (ctx.renderHtmlRender) {
    return <div className="min-w-0 px-1">{ctx.renderHtmlRender(row)}</div>;
  }
  return (
    <div className="html-preview-lane relative min-w-0 px-1">
      <HtmlRenderFrame
        key={row.htmlRender.attachmentId}
        environmentId={ctx.activeThreadEnvironmentId}
        htmlRender={row.htmlRender}
        threadRef={ctx.threadRef ?? undefined}
        onFullscreenChange={onFullscreenChange}
      />
      {/* The highlight observer needs a data-thread-find-text node to notice this row mounting. */}
      <span
        aria-hidden
        data-thread-find-text
        data-thread-find-visual
        className={cn(
          "pointer-events-none absolute inset-0 rounded-md",
          active &&
            "outline-2 outline-(color:--app-theme-search-match-active-background,oklch(0.774202_0.151946_74.331))",
        )}
      />
    </div>
  );
}

export function McpAppTimelineRow({ row }: { row: Extract<TimelineRow, { kind: "mcp-app" }> }) {
  const ctx = use(TimelineRowCtx);
  const { awaitingUser } = use(TimelineRowActivityCtx);

  return (
    <div className="min-w-0 px-1">
      <McpAppFrame
        key={row.mcpApp.attachmentId}
        environmentId={ctx.activeThreadEnvironmentId}
        threadId={row.sourceThreadId}
        conversationThreadId={ctx.threadRef?.threadId ?? row.sourceThreadId}
        itemId={row.itemId}
        revision={row.revision}
        app={row.mcpApp}
        onSendMessage={ctx.onSendAppMessage}
        awaitingUser={awaitingUser}
        onFullscreenChange={(fullscreen) => ctx.onAppFullscreenChange(row.id, fullscreen)}
      />
    </div>
  );
}
