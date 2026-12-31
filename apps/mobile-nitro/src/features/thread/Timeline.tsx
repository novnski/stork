import { useAtomValue } from "@effect/atom-react";
import { errorDisplayMessage } from "@novnski/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@novnski/client-runtime/state/runtime";
import { mcpMessageColors } from "@novnski/shared/mobileTheme";
import { messageSenderReference, threadReferenceRef } from "@novnski/client-runtime/thread-origin";
import { voiceMessageDuration } from "@novnski/shared/speech";
import { formatMessageTimestamp } from "@novnski/shared/messageTimestamp";
import { commandNotificationLabel } from "@novnski/shared/toolActivity";
import { notificationChildThreadId } from "@novnski/client-runtime/state/thread-execution";
import {
  type SubagentThreadTarget,
  subagentThreadTarget,
} from "@novnski/client-runtime/state/thread-subagents";
import {
  isMcpMessage,
  mcpMessagePreview,
  resolveUserMessageDelivery,
  resolveUserMessageIntentBadge,
  resolveUserMessageFileCards,
  resolveUserMessagePresentation,
  splitUserMessageFileQuotes,
  withoutVoiceReferences,
} from "@novnski/client-runtime/user-message";
import {
  isJsonToolText,
  threadReadTarget,
  toolCallLines,
  turnItemDetailRevision,
} from "@novnski/client-runtime/work-log/item-detail";
import {
  conversationGroupLabel,
  formatItemFullDetail,
  threadToolResult,
  formatLiveThoughtPreview,
  isContextCompactionActivityGroup,
  isContextHandoffActivityGroup,
  type ThreadFeedActivity,
  type ThreadFeedEntry,
  type WorkRowCopyRequest,
  workEntryRowLabel,
} from "@novnski/client-runtime/work-log/thread-feed";
import {
  getQuestionAnswerHistory,
  userInputRequestQuestions,
} from "@novnski/client-runtime/work-log/user-input";
import {
  messagePreviewLine,
  resolveWorkEntryToolPresentation,
  type ToolGroupSummaryKind,
  toolGroupAction,
} from "@novnski/client-runtime/work-log/presentation";
import type { TurnReceipt as TurnReceiptData } from "@novnski/client-runtime/work-log/turn-receipt";
import type { AssistantCitation } from "@novnski/contracts/assistantCitations";
import { type EnvironmentId, type RunId, MessageId } from "@novnski/contracts/baseSchemas";
import type { ChatAttachment } from "@novnski/contracts/chatAttachment";
import type { ReviewCommentContextRecord } from "@novnski/contracts/composerContext";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import type { ThreadGuestMessage } from "@novnski/contracts/guestShare";
import type { OrchestrationV2ProjectedTurnItem } from "@novnski/contracts/orchestrationV2";
import { isThreadMoveMessage } from "@novnski/contracts/orchestratorMcp";
import {
  assistantCitationLabel,
  assistantCitationsToPlainText,
  collectAssistantCitations,
} from "@novnski/shared/assistantCitations";
import { replaceComposerContextReferences } from "@novnski/shared/composerContextReferences";
import { blankCodexQuestionFences } from "@novnski/shared/codexQuestionBlocks";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { graphemePrefix } from "@novnski/shared/graphemes";
import { proposedPlanTitle, stripDisplayedPlanMarkdown } from "@novnski/shared/proposedPlanText";
import { hostedThreadLink } from "@novnski/shared/threadLinks";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { msg, plural, part } from "gt-i18n";
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSecondClock } from "../../lib/useSecondClock.ts";
import { type StackNavigationProp, useNavigation } from "nitro-ui-navigation";
import { Text, View, type ViewRef } from "nitro-ui-renderer";
import type { View as NativeView } from "nitro-ui-renderer/hybrids";

import { m as mNow, useMessages } from "../../i18n/messages.ts";
import { openScheduledTask } from "../../navigation/rootNavigation.ts";
import { copyText, openUrl } from "../../platform/native.ts";
import type { DetailRoutes } from "../../routes.ts";
import type { DraftAttachment } from "../../state/composerAttachments.ts";
import { orchestrationEnvironment } from "../../state/orchestration.ts";
import { projectEnvironment } from "../../state/projects.ts";
import { environmentServerConfigsAtom, useDeadlinePassed } from "../../state/threadList.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { useScheduledTaskTitle } from "../../state/server.ts";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads.ts";
import { Button } from "../../ui/Button.tsx";
import { useAppearanceTypography } from "../../ui/fonts.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { Shimmer } from "../../ui/Shimmer.tsx";
import { TypingDots } from "../../ui/TypingDots.tsx";
import { colorWithAlpha, type Theme, useTheme } from "../../ui/theme.ts";
import { alert, prompt } from "../../ui/uikit.ts";
import { AgentRequestCard, isAgentRequestActivityGroup } from "./AgentRequestCards.tsx";
import { VoiceMessage } from "./AttachmentStrip.tsx";
import {
  FileQuoteCard,
  openAssistantCitationSheet,
  citeSelection,
  openQuoteAssistantMessageSheet,
} from "./AssistantCitationSheet.tsx";
import { ForkButton } from "./ForkButton.tsx";
import { CommandOutput } from "./ThreadBackgroundWorkScreen.tsx";
import { GuestBubbleTint, GuestMessageName } from "./guestMessageStyle.tsx";
import { MessageMarkdown, useThreadLinkPress } from "./MessageMarkdown.tsx";
import { useLinkedThreadReach } from "./ThreadAgentsScreen.tsx";
import { useThreadInspectorPreviewOpener } from "./threadInspectorContext.ts";
import {
  inlineReferencedAttachmentIds,
  userMessageMarkdown,
  withoutAssistantCitations,
  withSecretNames,
} from "./userMessageText.ts";
import { HomeWidgetCard } from "./HomeWidgetCard.tsx";
import { TimelineHtmlRender } from "./HtmlRender.tsx";
import { TimelineMcpApp } from "./McpApp.tsx";
import { useMcpSignIn } from "./McpSignInSheet.tsx";
import { ThreadGuestPendingMessage } from "./ThreadGuestShareBar.tsx";
import {
  ContextDividerLabel,
  ThreadHandoffRow,
  ThreadModelSwitchNote,
  ThreadMovedDivider,
} from "./ThreadHandoffRow.tsx";
import { ImageAlbum } from "./ImageAlbum.tsx";
import { useRowArrival } from "./timelineArrivals.ts";
import { TurnReceipt } from "./TurnReceipt.tsx";
import { ViewedImages } from "./ViewedImages.tsx";
import {
  AttachmentFileCard,
  AttachmentImage,
  FILE_CARD_WIDTH,
  isImageAttachment,
  isMediaAttachment,
  UserMessageMedia,
} from "./MessageAttachments.tsx";
import { SubagentProviderMark, useSubagentProvider, SubagentStatusDot } from "./SubagentMeta.tsx";
import { resolveSubagentRowPresentation } from "./threadAgentsPresentation.ts";
import { preferencesAtom } from "../../state/preferences.ts";
import { useTimelineEmbedWidth } from "./embedWidth.ts";
import { type WorktreeSetupCardProps, WorktreeSetupFoldChip } from "./WorktreeSetupCard.tsx";

/** What a row needs from the screen besides its own entry: toggles, copy and history. */
export interface TimelineActions {
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | null;
  readonly canQuote: boolean;
  readonly onQuote: (citation: AssistantCitation) => void;
  readonly copyWorkRow: (
    request: Omit<WorkRowCopyRequest, "fetchTurnItem">,
    onCopied?: (rowId: string) => void,
  ) => void;
  readonly toggleRow: (rowId: string, groupId?: string) => void;
  readonly toggleGroup: (groupId: string) => void;
  readonly openActivity: () => void;
  readonly openAgents: () => void;
  readonly toggleFold: (runId: RunId, deferredWorkItemIds?: ReadonlyArray<string>) => void;
  readonly loadEarlier: () => void;
  /** Opens the review of what one turn changed. */
  readonly openTurnChanges: (turnCount: number) => void;
  /** The rows on screen by id, for finding how far the user has read. */
  readonly rowViews: Map<string, ViewRef>;
}

export const TimelineContext = createContext<TimelineActions | null>(null);

function useActions(): TimelineActions {
  const actions = useContext(TimelineContext);
  if (actions === null) throw new Error("Timeline rows render inside TimelineContext");
  return actions;
}

/**
 * The Cite handler of one message. Its identity has to hold across renders: the
 * memoized markdown below re-renders and rebinds its native listeners when it changes.
 */
function useCiteSelection(messageId: MessageId) {
  const { threadRef, canQuote, onQuote } = useActions();
  return useMemo(
    () => (canQuote ? citeSelection({ ...threadRef, messageId }, onQuote) : undefined),
    [canQuote, threadRef, messageId, onQuote],
  );
}

/** One feed entry as a list cell, with the screen state that changes how it draws. */
export interface TimelineRow {
  readonly entry: ThreadFeedEntry & {
    readonly pendingRecordings?: ReadonlyArray<DraftAttachment>;
    readonly pendingMediaLabel?: string;
    readonly pendingFileLabel?: string;
  };
  /** Expanded work rows among this entry's activities, joined, so a toggle redraws the cell. */
  readonly expandedRowIds: ReadonlyArray<string>;
  readonly showAssistantMeta: boolean;
  readonly continuesMcp?: boolean;
  readonly groupStart?: string | null;
  /** The "New messages" line stands above this row. */
  readonly startsNewMessages?: boolean;
  /** On the last message of a finished turn that changed files, in "chat" mode. */
  readonly receipt?: TurnReceiptData | undefined;
  readonly compactionActive: boolean;
  readonly foldLoadFailed?: boolean;
  readonly worktreeSetupFold?: WorktreeSetupCardProps | null;
  /** The cached entry can be out of date while the thread checks in. */
  readonly dimmed?: boolean;
}

// toLocaleString builds a new ICU formatter per call, which is slow on Hermes.
let shortDateTime: Intl.DateTimeFormat | undefined;
function shortDateTimeFormat(): Intl.DateTimeFormat {
  shortDateTime ??= new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return shortDateTime;
}

/** apps/mobile's message timestamp: time for today, with the day and month before that. */
export function formatMessageTime(iso: string): string {
  return formatMessageTimestamp(iso);
}

// apps/mobile's workRowSymbolName.
const ACTIVITY_SYMBOL: Record<ThreadFeedActivity["icon"], string> = {
  agent: "robot",
  alert: "exclamationmark.triangle",
  browser: "safari",
  check: "checkmark",
  command: "terminal",
  computer: "browser.app",
  code: "chevron.left.forwardslash.chevron.right",
  edit: "square.and.pencil",
  eye: "eye",
  "file-text": "doc.text",
  globe: "globe",
  search: "magnifyingglass",
  stop: "stop.fill",
  hammer: "hammer",
  lock: "lock",
  message: "bubble.left",
  warning: "xmark",
  wrench: "wrench",
  zap: "bolt",
};

const SUMMARY_TOOL_SYMBOL = {
  browser: "safari",
  device: "iphone",
  "pull-request": "arrow.triangle.pull",
  acvila: "sparkles",
} as const;

// apps/mobile's toolGroupSummarySymbolName.
function summarySymbol(kind: ToolGroupSummaryKind): string {
  switch (kind) {
    case "pull-request":
    case "link-pr":
    case "unlink-pr":
    case "list-prs":
    case "watch-pr":
    case "unwatch-pr":
      return "arrow.triangle.pull";
    case "read":
      return "doc.text";
    case "edit":
      return "square.and.pencil";
    case "thread-create":
      return "bubble.left";
    case "command":
      return "terminal";
    case "device":
      return "iphone";
    case "browser":
    case "search":
      return "globe";
    case "file-search":
    case "unspecified-search":
    case "code-search":
      return "magnifyingglass";
    case "other":
      return "wrench";
    case "reasoning":
      return "brain";
    case "agent-tool":
      return "robot";
    case "tone-tool":
      return "bolt";
    case "dynamic-tool":
    case "update":
    case "mixed":
      return "hammer";
  }
}

const COPY_FEEDBACK_MS = 1200;

const COPY_LAYOUT_28 = {
  width: 28,
  height: 28,
  alignItems: "center",
  justifyContent: "center",
} as const;
const COPY_LAYOUT_30 = {
  width: 30,
  height: 30,
  alignItems: "center",
  justifyContent: "center",
} as const;
const FLEX_ONE = { flex: 1 } as const;
const FLEX_ONE_MIN_ZERO = { flex: 1, minWidth: 0 } as const;
const FLEX_SHRINK = { flexShrink: 1 } as const;
const FLEX_SHRINK_MIN_ZERO = { flexShrink: 1, minWidth: 0 } as const;
const NO_SHRINK = { flexShrink: 0 } as const;
const FLEX_GROW = { flexGrow: 1 } as const;
const ICON_SLOT = { width: 20 } as const;
const ICON_SLOT_TOP = { width: 20, paddingTop: 3 } as const;
const CHEVRON_SLOT = { width: 16, alignItems: "center" } as const;
const USER_OUTER_LAYOUT = {
  paddingLeft: 56,
  paddingRight: 16,
  paddingTop: 14,
  alignItems: "flex-end",
  gap: 6,
} as const;
const MOVED_NOTE_LAYOUT = { alignItems: "flex-end", paddingRight: 16 } as const;
const USER_ATTRIBUTION_LAYOUT = { marginRight: 4 } as const;
const USER_BUBBLE_LAYOUT = {
  gap: 8,
  paddingLeft: 14,
  paddingRight: 14,
  paddingTop: 10,
  paddingBottom: 10,
} as const;
const AUTOMATION_BUBBLE_COLLAPSED_LAYOUT = { maxWidth: "100%" } as const;
const AUTOMATION_BUBBLE_EXPANDED_LAYOUT = { alignSelf: "stretch" } as const;
const AUTOMATION_HEADER_LAYOUT = {
  minHeight: 40,
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
  paddingLeft: 14,
  paddingRight: 14,
  paddingTop: 8,
  paddingBottom: 8,
} as const;
const AUTOMATION_BODY_LAYOUT = {
  gap: 8,
  paddingLeft: 14,
  paddingRight: 14,
  paddingBottom: 12,
} as const;
const AUTOMATION_META_LAYOUT = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  marginRight: 2,
} as const;
const AUTOMATION_LINK_LAYOUT = {
  minHeight: 28,
  justifyContent: "center",
} as const;
const USER_META_LAYOUT = {
  flexDirection: "row",
  alignItems: "center",
  gap: 4,
  marginRight: 2,
} as const;
const ASSISTANT_META_LAYOUT = { flexDirection: "row", alignItems: "center", gap: 4 } as const;
const ASSISTANT_OUTER_META = {
  paddingLeft: 16,
  paddingRight: 16,
  paddingTop: 8,
  paddingBottom: 16,
  gap: 8,
} as const;
const ASSISTANT_OUTER_COMPACT = {
  paddingLeft: 16,
  paddingRight: 16,
  paddingTop: 8,
  paddingBottom: 4,
  gap: 8,
} as const;
const RUN_FOLD_OUTER = { paddingLeft: 16, paddingRight: 16, paddingTop: 4 } as const;
const RUN_FOLD_ROW = {
  minHeight: 40,
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  paddingLeft: 8,
  paddingRight: 8,
} as const;
const RUN_FOLD_DIVIDER = { height: 1, marginBottom: 4 } as const;
const RUN_FOLD_SKELETON_OUTER = {
  gap: 8,
  paddingLeft: 12,
  paddingRight: 12,
  paddingBottom: 10,
} as const;
const RUN_FOLD_SKELETON_ROW = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
} as const;
const RUN_FOLD_SKELETON_ICON = { width: 12, height: 12 } as const;
const RUN_FOLD_SKELETON_BARS = [
  { height: 10, width: "40%" },
  { height: 10, width: "60%" },
  { height: 10, width: "33%" },
] as const;
const WORK_TOGGLE_OUTER = { paddingLeft: 20, paddingRight: 16, gap: 2 } as const;
const AGENT_ASIDE_OUTER = { paddingLeft: 16, paddingRight: 16, paddingBottom: 4 } as const;
const THOUGHT_BUBBLE = {
  alignSelf: "flex-start",
  paddingHorizontal: 14,
  paddingVertical: 9,
  gap: 4,
} as const;
const THOUGHT_TOGGLE = { minHeight: 32, justifyContent: "center" } as const;
const TYPING_BUBBLE = {
  alignSelf: "flex-start",
  maxWidth: "100%",
  minHeight: 44,
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  paddingHorizontal: 14,
} as const;
const WORK_TOGGLE_THOUGHT = { flexDirection: "row", alignItems: "flex-start", gap: 6 } as const;
const WORK_TOGGLE_ROW = {
  minHeight: 32,
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
} as const;
const WORK_READ_OUTER = { flexDirection: "row", alignItems: "center" } as const;
const WORK_READ_ROW = { ...WORK_TOGGLE_ROW, flex: 1 } as const;
const ACTIVITY_GROUP_CONT = { paddingLeft: 20, paddingRight: 16, paddingBottom: 0 } as const;
const ACTIVITY_GROUP_END = { paddingLeft: 20, paddingRight: 16, paddingBottom: 4 } as const;
const SENT_MESSAGE_OUTER = {
  paddingLeft: 16,
  paddingRight: 16,
  paddingBottom: 4,
  gap: 8,
} as const;

interface TimelineThemeStyles {
  readonly userBubble: { readonly background: string; readonly cornerRadius: 20 };
  readonly divider: { readonly background: string };
  readonly skeletonIcon: { readonly background: string; readonly cornerRadius: 4 };
  readonly skeletonBar: { readonly background: string; readonly cornerRadius: 5 };
}
const timelineThemeStyles = new WeakMap<Theme, TimelineThemeStyles>();
function getTimelineThemeStyles(theme: Theme): TimelineThemeStyles {
  let cached = timelineThemeStyles.get(theme);
  if (cached === undefined) {
    cached = {
      userBubble: { background: theme.userBubble, cornerRadius: 20 },
      divider: { background: theme.borderSubtle },
      skeletonIcon: { background: theme.subtleStrong, cornerRadius: 4 },
      skeletonBar: { background: theme.subtleStrong, cornerRadius: 5 },
    };
    timelineThemeStyles.set(theme, cached);
  }
  return cached;
}

/** apps/mobile's CopyTextButton: copies with a haptic and shows a checkmark for a moment. */
export const CopyButton = memo(function CopyButton(props: {
  readonly text: string;
  readonly size?: number;
  readonly title?: string;
}) {
  const theme = useTheme();
  const m = useMessages();
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const copied = copiedText === props.text && props.text.length > 0;
  const size = props.size ?? 28;
  const layout =
    size === 28
      ? COPY_LAYOUT_28
      : size === 30
        ? COPY_LAYOUT_30
        : {
            width: size,
            height: size,
            alignItems: "center" as const,
            justifyContent: "center" as const,
          };
  return (
    <Pressable
      onPress={() => {
        const text = props.text;
        if (text.length === 0) return;
        copyText(text);
        setCopiedText(text);
        setTimeout(
          () => setCopiedText((current) => (current === text ? null : current)),
          COPY_FEEDBACK_MS,
        );
      }}
      accessibilityTitle={copied ? m(msg("Copied")) : (props.title ?? m(msg("Copy message")))}
      layout={layout}
    >
      <Icon name={copied ? "checkmark" : "doc.on.doc"} size={13} color={theme.iconSubtle} />
    </Pressable>
  );
});

export function messageFoldRowId(messageId: string): string {
  return `message:${messageId}`;
}

export function isAutomationMessage(
  message: Extract<ThreadFeedEntry, { type: "message" }>["message"],
): boolean {
  return (
    message.role === "user" &&
    !isThreadMoveMessage(message) &&
    resolveUserMessagePresentation(message).attribution === "automation"
  );
}

function UserMessageBubbleContent(props: {
  readonly threadRef: ScopedThreadRef;
  readonly citations: ReturnType<typeof collectAssistantCitations>;
  readonly bubbleAttachments: ReadonlyArray<ChatAttachment>;
  readonly inlineAttachmentIds: ReadonlySet<string>;
  readonly bubbleViews: Map<string, NativeView>;
  readonly mediaWidth: number;
  readonly markdown: string | null;
  readonly text: string;
  readonly shown: string;
  readonly quotes: ReadonlyArray<{
    readonly record: ReviewCommentContextRecord;
    readonly start: number;
  }>;
  /** Inherited history (a side chat's parent) resolves its links in the thread it was sent in. */
  readonly reply: OrchestrationV2ProjectedTurnItem | undefined;
}) {
  const { workspaceRoot } = useActions();
  const theme = useTheme();
  const bubbleImages = props.bubbleAttachments.filter(isImageAttachment);
  return (
    <>
      {props.citations.length > 0 ? (
        <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {props.citations.map((match) => (
            <Pressable
              key={`${match.start}:${match.end}`}
              onPress={() => openAssistantCitationSheet({ citation: match.citation })}
              layout={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingLeft: 8,
                paddingRight: 8,
                paddingTop: 4,
                paddingBottom: 4,
              }}
              style={{
                background: colorWithAlpha(theme.userBubbleForeground, 0x20 / 255),
                cornerRadius: 10,
              }}
            >
              <Icon name="text.bubble" size={11} color={theme.userBubbleForeground} />
              <Text
                fontSize={12}
                fontWeight="medium"
                color={theme.userBubbleForeground}
                numberOfLines={1}
                iosRenderer="label"
              >
                {assistantCitationLabel(match.citation)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {props.bubbleAttachments.map((attachment) =>
        isImageAttachment(attachment) ? (
          <AttachmentImage
            key={attachment.id}
            threadRef={props.threadRef}
            attachment={attachment}
            gallery={bubbleImages}
            views={props.bubbleViews}
            size={
              props.inlineAttachmentIds.size > 0
                ? { width: 96, height: 96 }
                : {
                    width: props.mediaWidth - 28,
                    height: Math.round((props.mediaWidth - 28) / 1.3),
                  }
            }
            cornerRadius={14}
            background={colorWithAlpha(theme.userBubbleForeground, 0x26 / 255)}
          />
        ) : (
          <AttachmentFileCard
            key={attachment.id}
            threadRef={props.threadRef}
            attachment={attachment}
            maxWidth={props.mediaWidth - 28}
          />
        ),
      )}
      {props.markdown !== null ? (
        <MessageMarkdown
          threadRef={props.threadRef}
          workspaceRoot={workspaceRoot}
          text={props.markdown}
          variant="userBubble"
          reply={props.reply}
        />
      ) : props.text.length > 0 ? (
        <Text fontSize={16} lineHeight={22} color={theme.userBubbleForeground}>
          {props.shown}
        </Text>
      ) : null}
      {props.quotes.map(({ record, start }) => (
        <FileQuoteCard key={start} record={record} />
      ))}
    </>
  );
}

/** Automation prompts are long, repeated runbooks; a folded bubble keeps them out of the way. */
const AutomationMessage = memo(function AutomationMessage(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "message" }>;
  readonly expanded: boolean;
}) {
  const theme = useTheme();
  const styles = getTimelineThemeStyles(theme);
  const m = useMessages();
  const { threadRef, toggleRow } = useActions();
  const { message } = props.entry;
  const mediaWidth = Math.max(0, useTimelineEmbedWidth() - 40);
  const bubbleViews = useState(() => new Map<string, NativeView>())[0];
  const modelSwitch =
    message.projectedItem?.item.type === "user_message"
      ? message.projectedItem.item.modelSwitch
      : undefined;
  const presentation = resolveUserMessagePresentation(message);
  const taskTitle = useScheduledTaskTitle(threadRef.environmentId, presentation.scheduledTaskId);
  const body = splitUserMessageFileQuotes(
    withSecretNames(presentation.text),
    message.context?.records,
  );
  const citations = collectAssistantCitations(body.text);
  const withoutRefs = replaceComposerContextReferences(
    body.text,
    (reference) => reference.label || reference.kind,
  );
  // Copy takes the quoted text along; the bubble shows it as a chip instead.
  const copied = citations.length > 0 ? assistantCitationsToPlainText(withoutRefs) : withoutRefs;
  const shown = citations.length > 0 ? withoutAssistantCitations(withoutRefs) : withoutRefs;
  const text = shown.trim();
  const markdown = text.length > 0 ? userMessageMarkdown(body.text, shown) : null;
  const attachments = message.attachments ?? [];
  const inlineAttachmentIds = inlineReferencedAttachmentIds(message);
  const summary = (taskTitle ?? text.split(/\r?\n/, 1)[0] ?? "").normalize("NFC");
  const hasBody =
    text.length > 0 || attachments.length > 0 || citations.length > 0 || body.quotes.length > 0;
  const rowId = messageFoldRowId(message.id);
  const scheduledTaskId = presentation.scheduledTaskId;

  return (
    <View>
      <View layout={USER_OUTER_LAYOUT}>
        <View
          layout={
            props.expanded ? AUTOMATION_BUBBLE_EXPANDED_LAYOUT : AUTOMATION_BUBBLE_COLLAPSED_LAYOUT
          }
          style={styles.userBubble}
        >
          <Pressable onPress={() => toggleRow(rowId)} layout={AUTOMATION_HEADER_LAYOUT}>
            <Icon name="calendar.badge.clock" size={14} color={theme.userBubbleForegroundMuted} />
            <Text
              fontSize={14}
              fontWeight="medium"
              color={theme.userBubbleForegroundMuted}
              numberOfLines={1}
              iosRenderer="label"
              layout={NO_SHRINK}
            >
              {m(msg("Automation"))}
            </Text>
            {summary.length > 0 ? (
              <Text
                fontSize={14}
                color={theme.userBubbleForeground}
                numberOfLines={1}
                iosRenderer="label"
                layout={props.expanded ? FLEX_ONE_MIN_ZERO : FLEX_SHRINK_MIN_ZERO}
              >
                {summary}
              </Text>
            ) : props.expanded ? (
              <View layout={FLEX_ONE} />
            ) : null}
            <Chevron expanded={props.expanded} collapsed="down" size={11} />
          </Pressable>
          {props.expanded && hasBody ? (
            <View layout={AUTOMATION_BODY_LAYOUT}>
              <UserMessageBubbleContent
                threadRef={threadRef}
                citations={citations}
                bubbleAttachments={attachments}
                inlineAttachmentIds={inlineAttachmentIds}
                bubbleViews={bubbleViews}
                mediaWidth={mediaWidth}
                markdown={markdown}
                text={text}
                shown={shown}
                quotes={body.quotes}
                reply={message.projectedItem}
              />
            </View>
          ) : null}
        </View>
        {modelSwitch ? (
          <ThreadModelSwitchNote
            environmentId={threadRef.environmentId}
            modelSwitch={modelSwitch}
          />
        ) : null}
        {props.expanded ? (
          <View layout={AUTOMATION_META_LAYOUT}>
            {scheduledTaskId !== undefined ? (
              <Pressable
                onPress={() => openScheduledTask(threadRef.environmentId, scheduledTaskId)}
                layout={AUTOMATION_LINK_LAYOUT}
              >
                <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
                  {m(msg("Open automation"))}
                </Text>
              </Pressable>
            ) : null}
            <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
              {formatMessageTime(message.createdAt)}
            </Text>
            {copied.trim().length > 0 ? <CopyButton text={copied} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});

function McpSenderName({
  target,
  title,
  accent,
}: {
  target: ScopedThreadRef;
  title: string | undefined;
  accent: string;
}) {
  const m = useMessages();
  const { threadRef } = useActions();
  const openLink = useThreadLinkPress(threadRef);
  const name = useAtomValue(
    environmentThreadShells.quietThreadShellAtom(target),
    (shell) => shell?.title,
  );
  return (
    <Pressable
      onPress={() => openLink(hostedThreadLink(target))}
      layout={{ flexDirection: "row", alignItems: "center", flexShrink: 1, gap: 4, minHeight: 28 }}
    >
      <Text
        fontSize={13}
        fontWeight="medium"
        numberOfLines={1}
        color={accent}
        layout={{ flexShrink: 1 }}
      >
        {m(msg`From ${{ origin: name || title?.trim() || m(msg("Agent")) }}`)}
      </Text>
    </Pressable>
  );
}

function McpDeliveryBadge({
  message,
}: {
  message: Extract<TimelineRow["entry"], { type: "message" }>["message"];
}) {
  const theme = useTheme();
  const m = useMessages();
  const chatMode = useAtomValue(preferencesAtom, (p) => p.toolCallVisibility === "chat");
  const badge = resolveUserMessageIntentBadge(
    message.inputIntent,
    resolveUserMessageDelivery({
      intent: message.inputIntent,
      status: message.projectedItem?.item.status,
      continuesSteer: false,
    }),
    m,
    chatMode,
  );
  if (!badge) return null;
  return (
    <View layout={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {badge?.label ? (
        <Text fontSize={12} color={theme.secondary}>
          {badge.label}
        </Text>
      ) : null}
      {badge?.problemLabel ? (
        <Text fontSize={12} color={theme.danger}>
          {badge.problemLabel}
        </Text>
      ) : null}
    </View>
  );
}

const UserMessage = memo(function UserMessage(props: {
  readonly continuesMcp: boolean;
  readonly expanded: boolean;
  readonly entry: Extract<TimelineRow["entry"], { type: "message" }>;
}) {
  const theme = useTheme();
  const styles = getTimelineThemeStyles(theme);
  const m = useMessages();
  const { threadRef, toggleRow } = useActions();
  const { message } = props.entry;
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  // The column right of USER_OUTER_LAYOUT's 56 pt inset.
  const mediaWidth = Math.max(0, useTimelineEmbedWidth() - 40);
  const bubbleViews = useState(() => new Map<string, NativeView>())[0];
  const modelSwitch =
    message.projectedItem?.item.type === "user_message"
      ? message.projectedItem.item.modelSwitch
      : undefined;
  if (isThreadMoveMessage(message)) {
    return (
      <View>
        <ThreadMovedDivider
          fromEnvironmentId={message.linkedSender?.environmentId}
          toEnvironmentId={threadRef.environmentId}
        />
        {modelSwitch ? (
          <View layout={MOVED_NOTE_LAYOUT}>
            <ThreadModelSwitchNote
              environmentId={threadRef.environmentId}
              modelSwitch={modelSwitch}
            />
          </View>
        ) : null}
      </View>
    );
  }
  const presentation = resolveUserMessagePresentation(message);
  const mcp = isMcpMessage(message);
  const sender = mcp ? messageSenderReference(message) : null;
  const mcpColors = mcp ? mcpMessageColors(theme.userBubbleForeground) : null;
  const body = splitUserMessageFileQuotes(
    withSecretNames(
      withoutVoiceReferences(presentation.text, message.context, message.attachments ?? []),
    ),
    message.context?.records,
  );
  const citations = collectAssistantCitations(body.text);
  // Context chips, such as review comments, read as their labels.
  const withoutRefs = replaceComposerContextReferences(
    body.text,
    (reference) => reference.label || reference.kind,
  );
  // Copy takes the quoted text along; the bubble shows it as a chip instead.
  const copied = citations.length > 0 ? assistantCitationsToPlainText(withoutRefs) : withoutRefs;
  const shown = citations.length > 0 ? withoutAssistantCitations(withoutRefs) : withoutRefs;
  const text = shown.trim();
  // Null for text that markdown would draw the same, which keeps its plain text node.
  const markdown = text.length > 0 ? userMessageMarkdown(body.text, shown) : null;
  const attachments = message.attachments ?? [];
  // apps/mobile: media stands above the bubble, and a message of only files is file cards.
  const standaloneMedia =
    presentation.attribution !== "agent" && presentation.attribution !== "guest";
  const media = standaloneMedia ? attachments.filter(isMediaAttachment) : [];
  const fileCards = standaloneMedia
    ? resolveUserMessageFileCards({
        text: presentation.text,
        attachments,
        context: message.context,
      })
    : null;
  const inlineAttachmentIds = inlineReferencedAttachmentIds(message);
  const bubbleAttachments =
    fileCards !== null
      ? []
      : // A referenced file reads as a plain label in the text, so its card stays to open it.
        attachments.filter((attachment) => !(standaloneMedia && isMediaAttachment(attachment)));
  const recordings = props.entry.pendingRecordings ?? [];
  const hasAttachments = recordings.length > 0 || bubbleAttachments.length > 0;
  const preview = mcp ? mcpMessagePreview(text) : null;
  const foldReport = mcp && (text.length > 480 || text.split("\n", 9).length === 9);
  const voiceOnly =
    standaloneMedia &&
    !props.entry.pendingFileLabel &&
    !body.text.trim() &&
    body.quotes.length === 0 &&
    hasAttachments &&
    bubbleAttachments.every((attachment) => voiceMessageDuration(attachment) !== null);
  return (
    <View>
      <View layout={USER_OUTER_LAYOUT}>
        {mcp && !props.continuesMcp ? <McpDeliveryBadge message={message} /> : null}
        {presentation.attribution === "acvila" ? (
          <Text
            fontSize={11}
            fontWeight="medium"
            color={theme.muted}
            layout={USER_ATTRIBUTION_LAYOUT}
          >
            {m(msg("Sent by Acvila"))}
          </Text>
        ) : presentation.attribution === "guest" ? (
          <GuestMessageName name={presentation.guestName ?? m(msg("Guest"))} />
        ) : null}
        {props.entry.pendingMediaLabel ? (
          <Text fontSize={14} color={theme.secondary} numberOfLines={1}>
            {props.entry.pendingMediaLabel}
          </Text>
        ) : null}
        {media.length > 0 ? (
          <UserMessageMedia threadRef={threadRef} attachments={media} maxWidth={mediaWidth} />
        ) : null}
        {fileCards?.map((attachment) => (
          <AttachmentFileCard
            key={attachment.id}
            threadRef={threadRef}
            attachment={attachment}
            maxWidth={mediaWidth}
            download
          />
        ))}
        {fileCards === null &&
        (text.length > 0 || hasAttachments || citations.length > 0 || body.quotes.length > 0) ? (
          <View
            layout={voiceOnly ? { gap: 8 } : USER_BUBBLE_LAYOUT}
            style={
              voiceOnly
                ? undefined
                : mcpColors
                  ? { ...styles.userBubble, background: mcpColors.background }
                  : styles.userBubble
            }
          >
            {presentation.attribution === "guest" ? <GuestBubbleTint /> : null}
            {mcpColors && !props.continuesMcp ? (
              sender ? (
                <McpSenderName
                  target={threadReferenceRef(sender, threadRef.environmentId)}
                  title={sender.title}
                  accent={mcpColors.accent}
                />
              ) : (
                <Text fontSize={13} fontWeight="medium" color={mcpColors.accent}>
                  {m(msg`From ${{ origin: "MCP" }}`)}
                </Text>
              )
            ) : null}
            {props.entry.pendingFileLabel ? (
              <Text
                layout={{ width: Math.min(FILE_CARD_WIDTH, mediaWidth - 28) }}
                fontSize={16}
                color={theme.userBubbleForeground}
                numberOfLines={1}
              >
                {props.entry.pendingFileLabel}
              </Text>
            ) : null}
            {recordings.map((recording, index) => (
              <Pressable
                key={recording.id}
                layout={{ alignSelf: "flex-start" }}
                onPress={() =>
                  navigation.push("ThreadAttachment", {
                    ...threadRef,
                    attachment: {
                      messageId: message.id,
                      recordingIndex: index,
                      name: recording.name,
                      mimeType: recording.mimeType,
                      sizeBytes: recording.sizeBytes,
                    },
                  })
                }
              >
                <VoiceMessage duration={voiceMessageDuration(recording)!} />
              </Pressable>
            ))}
            {foldReport && !props.expanded ? (
              <Text
                fontSize={16}
                lineHeight={22}
                numberOfLines={preview ? 0 : 4}
                color={theme.userBubbleForeground}
              >
                {preview ?? text}
              </Text>
            ) : (
              <UserMessageBubbleContent
                threadRef={threadRef}
                citations={citations}
                bubbleAttachments={bubbleAttachments}
                inlineAttachmentIds={inlineAttachmentIds}
                bubbleViews={bubbleViews}
                mediaWidth={mediaWidth}
                markdown={markdown}
                text={text}
                shown={shown}
                quotes={body.quotes}
                reply={message.projectedItem}
              />
            )}
            {foldReport ? (
              <Pressable
                onPress={() => toggleRow(messageFoldRowId(message.id))}
                layout={{
                  alignSelf: "flex-start",
                  justifyContent: "center",
                  minHeight: 36,
                }}
              >
                <Text
                  fontSize={13}
                  fontWeight="medium"
                  color={mcpColors?.accent ?? theme.userBubbleForegroundMuted}
                >
                  {props.expanded ? m(msg("Show less")) : m(msg("Read more"))}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {modelSwitch ? (
          <ThreadModelSwitchNote
            environmentId={threadRef.environmentId}
            modelSwitch={modelSwitch}
          />
        ) : null}
        <View layout={USER_META_LAYOUT}>
          <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
            {formatMessageTime(message.createdAt)}
          </Text>
          {copied.trim().length > 0 ? <CopyButton text={copied} /> : null}
        </View>
      </View>
    </View>
  );
});

const noStreamingText = Atom.make<string | null>(null);

const AssistantMessage = memo(function AssistantMessage(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "message" }>;
  readonly showMeta: boolean;
  readonly receipt: TurnReceiptData | undefined;
  readonly receiptOpen: boolean;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { threadRef, workspaceRoot, canQuote, onQuote, toggleRow, openTurnChanges } = useActions();
  const { receipt } = props;
  const { message } = props.entry;
  const embedWidth = useTimelineEmbedWidth();
  const views = useState(() => new Map<string, NativeView>())[0];
  const itemId = message.projectedItem?.item.id;
  const liveText = useAtomValue(
    message.streaming && itemId !== undefined
      ? environmentThreadDetails.assistantMessageTextAtom(threadRef, itemId)
      : noStreamingText,
  );
  const onCite = useCiteSelection(message.id);
  const text = liveText ?? message.text;
  const shownText = useMemo(() => blankCodexQuestionFences(text), [text]);
  const attachments = message.attachments ?? [];
  const hasText = text.trim().length > 0;
  if (!hasText && attachments.length === 0 && !receipt) return null;
  return (
    <View layout={props.showMeta ? ASSISTANT_OUTER_META : ASSISTANT_OUTER_COMPACT}>
      {hasText || receipt ? (
        <View
          layout={{
            paddingHorizontal: 14,
            paddingVertical: 9,
            maxWidth: Math.min(embedWidth, 560),
            alignSelf: "flex-start",
          }}
          style={{ background: theme.groupedCard, cornerRadius: 20 }}
        >
          {hasText ? (
            <MessageMarkdown
              threadRef={threadRef}
              workspaceRoot={workspaceRoot}
              text={shownText}
              streaming={message.streaming}
              mediaSizes={message.mediaSizes}
              onCite={onCite}
              reply={message.projectedItem}
            />
          ) : null}
          {receipt ? (
            <TurnReceipt
              receipt={receipt}
              threadRef={threadRef}
              open={props.receiptOpen}
              width={Math.min(embedWidth - 28, 320)}
              onToggle={() => toggleRow(messageFoldRowId(message.id))}
              onViewChanges={() => openTurnChanges(receipt.summary.checkpointTurnCount)}
            />
          ) : null}
        </View>
      ) : null}
      {attachments.map((attachment) =>
        isImageAttachment(attachment) ? (
          <AttachmentImage
            key={attachment.id}
            threadRef={threadRef}
            attachment={attachment}
            gallery={attachments.filter(isImageAttachment)}
            views={views}
            fitWidth={embedWidth}
            cornerRadius={14}
            background={theme.subtle}
          />
        ) : (
          <AttachmentFileCard
            key={attachment.id}
            threadRef={threadRef}
            attachment={attachment}
            maxWidth={embedWidth}
          />
        ),
      )}
      {props.showMeta ? (
        <View layout={ASSISTANT_META_LAYOUT}>
          <CopyButton text={text} size={30} />
          {canQuote && hasText ? (
            <Pressable
              onPress={() =>
                openQuoteAssistantMessageSheet({
                  environmentId: threadRef.environmentId,
                  threadId: threadRef.threadId,
                  messageId: message.id,
                  markdown: text,
                  onCite: onQuote,
                })
              }
              accessibilityTitle={m(msg("Quote message"))}
              layout={COPY_LAYOUT_30}
            >
              <Icon name="text.bubble" size={13} color={theme.iconSubtle} />
            </Pressable>
          ) : null}
          {message.projectedItem ? (
            <ForkButton threadRef={threadRef} projectedItem={message.projectedItem} />
          ) : null}
          <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
            {formatMessageTime(message.createdAt)}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

function Chevron(props: {
  readonly expanded: boolean;
  readonly collapsed: "right" | "down";
  readonly size: number;
}) {
  const theme = useTheme();
  return (
    <Icon
      name={
        props.expanded
          ? props.collapsed === "right"
            ? "chevron.down"
            : "chevron.up"
          : `chevron.${props.collapsed}`
      }
      size={props.size}
      color={theme.iconSubtle}
    />
  );
}

const RunFold = memo(function RunFold(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "run-fold" }>;
  readonly foldLoadFailed?: boolean;
  readonly worktreeSetupFold?: WorktreeSetupCardProps | null;
}) {
  const theme = useTheme();
  const styles = getTimelineThemeStyles(theme);
  const m = useMessages();
  const { toggleFold, openAgents } = useActions();
  const { entry } = props;
  const active = !entry.expanded && entry.agents?.active;
  const count = !entry.expanded && (active || entry.agents?.total);
  const agentsLabel = entry.agentsOnly
    ? entry.label
    : !count
      ? null
      : active
        ? m(
            msg`${plural({ count }, { one: part`${{ count }} active agent`, other: part`${{ count }} active agents` })}`,
          )
        : m(
            msg`${plural({ count }, { one: part`${{ count }} agent`, other: part`${{ count }} agents` })}`,
          );
  const workingSince = entry.workingSince;
  const working = workingSince !== undefined;
  const nowMs = useSecondClock(working);
  const hasDeferredWork = (entry.deferredWorkItemIds?.length ?? 0) > 0;
  const error =
    !working && hasDeferredWork && props.foldLoadFailed === true
      ? m(msg("Couldn't load work. Tap to retry."))
      : null;
  const loading = !working && entry.expanded && hasDeferredWork && error === null;
  const label = working
    ? m(
        msg`Working for ${{ duration: formatDuration(Math.max(0, nowMs - Date.parse(workingSince)), m) }}`,
      )
    : error === null
      ? entry.label
      : `${entry.label} · ${error}`;
  return (
    <View layout={RUN_FOLD_OUTER}>
      <View layout={RUN_FOLD_ROW}>
        {entry.agentsOnly ? null : (
          <Pressable
            onPress={() => {
              if (!working || entry.agents) toggleFold(entry.runId, entry.deferredWorkItemIds);
            }}
            layout={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              flexShrink: 1,
              minHeight: 44,
            }}
          >
            <Text
              fontSize={14}
              fontWeight="medium"
              color={theme.muted}
              numberOfLines={1}
              iosRenderer="core-text"
              layout={FLEX_SHRINK}
            >
              {label}
            </Text>
            {entry.hasToolFailure ? (
              <Icon name="exclamationmark.circle" size={14} color={theme.danger} />
            ) : null}
            {working && !entry.agents ? null : (
              <Chevron expanded={entry.expanded} collapsed="right" size={13} />
            )}
          </Pressable>
        )}
        {agentsLabel ? (
          <>
            {!entry.agentsOnly ? <View layout={FLEX_GROW} /> : null}
            <Pressable
              onPress={openAgents}
              layout={{
                minHeight: 40,
                maxWidth: "52%",
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Text
                fontSize={14}
                fontWeight="medium"
                color={theme.muted}
                numberOfLines={1}
                iosRenderer="core-text"
                layout={FLEX_SHRINK}
              >
                {agentsLabel}
              </Text>
              <Icon name="chevron.right" size={12} color={theme.iconSubtle} />
            </Pressable>
          </>
        ) : null}
        {props.worktreeSetupFold ? (
          <>
            <View layout={FLEX_GROW} />
            <WorktreeSetupFoldChip {...props.worktreeSetupFold} />
          </>
        ) : null}
      </View>
      {entry.callSummary ? (
        <Text
          fontSize={12}
          lineHeight={17}
          color={theme.muted}
          numberOfLines={0}
          layout={{ paddingBottom: 8 }}
        >
          {entry.callSummary}
        </Text>
      ) : null}
      {loading ? (
        <View layout={RUN_FOLD_SKELETON_OUTER}>
          {RUN_FOLD_SKELETON_BARS.map((barLayout) => (
            <View key={barLayout.width} layout={RUN_FOLD_SKELETON_ROW}>
              <View layout={RUN_FOLD_SKELETON_ICON} style={styles.skeletonIcon} />
              <View layout={barLayout} style={styles.skeletonBar} />
            </View>
          ))}
        </View>
      ) : null}
      <View layout={RUN_FOLD_DIVIDER} style={styles.divider} />
    </View>
  );
});

const SHIMMER_SLOT = { flex: 1, flexDirection: "row", alignItems: "center", minWidth: 0 } as const;
const SHIMMER_CONTENT = {
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
  flexShrink: 1,
  minWidth: 0,
} as const;
const SHRINK = { flexShrink: 1 } as const;

/** apps/mobile's ShimmeringWorkContent: a live row's icon and label, muted with a foreground sweep. */
function ShimmerWorkContent(props: {
  readonly active: boolean;
  readonly label: string;
  readonly icon: string;
  /** Sits in the work log's fixed-width icon column. */
  readonly iconSlot?: boolean;
}) {
  const theme = useTheme();
  const copy = (highlighted: boolean) => (
    <View layout={SHIMMER_CONTENT}>
      {props.iconSlot ? (
        <View layout={ICON_SLOT}>
          <Icon
            name={props.icon}
            size={14}
            color={highlighted ? theme.foreground : theme.iconSubtle}
          />
        </View>
      ) : (
        <Icon
          name={props.icon}
          size={14}
          color={highlighted ? theme.foreground : theme.iconSubtle}
        />
      )}
      <Text
        fontSize={14}
        color={highlighted ? theme.foreground : theme.muted}
        numberOfLines={1}
        iosRenderer="label"
        layout={SHRINK}
      >
        {props.label}
      </Text>
    </View>
  );
  return (
    <View layout={SHIMMER_SLOT}>
      <Shimmer active={props.active} base={copy(false)} highlight={copy(true)} />
    </View>
  );
}

const ThinkingRow = memo(function ThinkingRow(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "thinking" }>;
}) {
  const m = useMessages();
  const { threadRef } = useActions();
  const { streamingSource } = props.entry;
  const liveText = useAtomValue(
    streamingSource !== undefined
      ? streamingSource.type === "reasoning"
        ? environmentThreadDetails.reasoningTextAtom(threadRef, streamingSource.itemId)
        : environmentThreadDetails.assistantMessageTextAtom(threadRef, streamingSource.itemId)
      : noStreamingText,
  );
  const liveLabel = liveText !== null ? formatLiveThoughtPreview(liveText) || undefined : undefined;
  const label =
    props.entry.providerStartingLabel ?? liveLabel ?? props.entry.label ?? m(msg("Thinking"));
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 32,
        paddingLeft: 22,
        paddingRight: 16,
      }}
    >
      <ShimmerWorkContent
        active
        label={label}
        icon={props.entry.waitingOnSubagents ? "robot" : "brain"}
      />
    </View>
  );
});

/** The agent typing: the same three dots whatever it does, with a few words on what that is. */
const ChatPresenceRow = memo(function ChatPresenceRow(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "chat-presence" }>;
}) {
  const theme = useTheme();
  const { openActivity } = useActions();
  const { label, phase } = props.entry;
  return (
    <View layout={AGENT_ASIDE_OUTER}>
      <Pressable
        onPress={openActivity}
        accessibilityTitle={label}
        layout={TYPING_BUBBLE}
        style={{ background: theme.groupedCard, cornerRadius: 20 }}
      >
        <TypingDots
          color={theme.muted}
          highlight={theme.foreground}
          still={phase === "waiting-user"}
        />
        {/* The words of the reply being written are right above. */}
        {phase === "writing" ? null : (
          <Text fontSize={14} color={theme.muted} numberOfLines={1} layout={SHRINK}>
            {label}
          </Text>
        )}
      </Pressable>
    </View>
  );
});

const WorkToggle = memo(function WorkToggle(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "work-toggle" }>;
}) {
  const theme = useTheme();
  const { threadRef, toggleGroup } = useActions();
  const { entry } = props;
  const liveReasoningText = useAtomValue(
    entry.streamingThoughtItemId !== undefined
      ? environmentThreadDetails.reasoningTextAtom(threadRef, entry.streamingThoughtItemId)
      : noStreamingText,
  );
  const thought =
    liveReasoningText !== null
      ? formatLiveThoughtPreview(liveReasoningText) || entry.thought
      : entry.thought;
  const icon = entry.toolSurface
    ? (ACTIVITY_SYMBOL[entry.toolSurface as ThreadFeedActivity["icon"]] ??
      summarySymbol(entry.summaryKind))
    : summarySymbol(entry.summaryKind);
  return (
    <View layout={WORK_TOGGLE_OUTER}>
      {thought ? (
        <Pressable onPress={() => toggleGroup(entry.groupId)} layout={WORK_TOGGLE_THOUGHT}>
          <View layout={ICON_SLOT_TOP}>
            <Icon name="brain" size={14} color={theme.iconSubtle} />
          </View>
          <Text fontSize={14} color={theme.muted} numberOfLines={4} layout={FLEX_ONE}>
            {thought}
          </Text>
        </Pressable>
      ) : null}
      <Pressable onPress={() => toggleGroup(entry.groupId)} layout={WORK_TOGGLE_ROW}>
        <ShimmerWorkContent
          active={entry.shimmer}
          label={entry.summary}
          icon={entry.summaryToolIcon ? SUMMARY_TOOL_SYMBOL[entry.summaryToolIcon] : icon}
          iconSlot
        />
        <Chevron expanded={entry.expanded} collapsed="down" size={11} />
      </Pressable>
    </View>
  );
});

// Longer than the lines a folded bubble shows, so "Read more" always has more to show.
const FOLDED_THOUGHT_LENGTH = 220;
const THOUGHT_PREVIEW_MAX_LENGTH = 500;

/** What the agent was thinking between two messages, as a quieter message of its own. */
const ThoughtsRow = memo(function ThoughtsRow(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "thoughts" }>;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { toggleGroup } = useActions();
  const embedWidth = useTimelineEmbedWidth();
  const { activities, expanded, groupId } = props.entry;
  const latest = activities.at(-1)!;
  const detail = latest.workEntry.detail ?? "";
  const folds =
    activities.length > 1 || latest.fetchesDetail || detail.trim().length > FOLDED_THOUGHT_LENGTH;
  return (
    <View layout={AGENT_ASIDE_OUTER}>
      <View
        layout={{ ...THOUGHT_BUBBLE, maxWidth: Math.min(embedWidth, 560) }}
        style={{ background: colorWithAlpha(theme.groupedCard, 0.6), cornerRadius: 20 }}
      >
        <Text fontSize={12} fontWeight="medium" color={theme.muted}>
          {m(
            msg`${plural({ count: activities.length }, { one: "Thought", other: part`${{ count: activities.length }} thoughts` })}`,
          )}
        </Text>
        {folds && !expanded ? (
          <Text fontSize={16} lineHeight={22} color={theme.secondary} numberOfLines={4}>
            {messagePreviewLine(graphemePrefix(detail, THOUGHT_PREVIEW_MAX_LENGTH))}
          </Text>
        ) : (
          activities.map((activity) => <ThoughtText key={activity.id} activity={activity} />)
        )}
        {folds ? (
          <Pressable onPress={() => toggleGroup(groupId)} layout={THOUGHT_TOGGLE}>
            <Text fontSize={13} fontWeight="semibold" color={theme.muted}>
              {expanded ? m(msg("Show less")) : m(msg("Read more"))}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

function ThoughtText({ activity }: { readonly activity: ThreadFeedActivity }) {
  const { threadRef, workspaceRoot } = useActions();
  return activity.fetchesDetail ? (
    <FetchedWorkRowDetail row={activity} />
  ) : (
    <MessageMarkdown
      threadRef={threadRef}
      workspaceRoot={workspaceRoot}
      text={activity.workEntry.detail ?? ""}
    />
  );
}

function detailTarget(environmentId: EnvironmentId, row: OrchestrationV2ProjectedTurnItem) {
  return orchestrationEnvironment.turnItem({
    environmentId,
    input: {
      threadId: row.sourceThreadId,
      itemId: row.sourceItemId,
      revision: turnItemDetailRevision(row.item),
    },
  });
}

// The list cell grows with its text; the tail keeps long output from taking the screen.
const OUTPUT_TAIL_LINES = 40;

function tail(text: string): string {
  const lines = text.split("\n");
  return lines.length <= OUTPUT_TAIL_LINES
    ? text
    : `…\n${lines.slice(-OUTPUT_TAIL_LINES).join("\n")}`;
}

function DetailText(props: {
  readonly text: string;
  readonly tone?: "muted" | "foreground" | "danger";
}) {
  const theme = useTheme();
  const { monoFont } = useAppearanceTypography();
  const color =
    props.tone === "danger"
      ? theme.danger
      : props.tone === "foreground"
        ? theme.foreground
        : theme.muted;
  return (
    <Text
      fontSize={12}
      lineHeight={17}
      color={color}
      numberOfLines={0}
      {...(monoFont && props.tone === "foreground" ? { font: monoFont } : {})}
    >
      {props.tone === "foreground" ? props.text : tail(props.text)}
    </Text>
  );
}

type DetailResult = ReturnType<typeof detailTarget> extends Atom.Atom<infer R> ? R : never;

/** Reads the row's settled detail from the server while it is open. */
function FetchedWorkRowDetail(props: { readonly row: ThreadFeedActivity }) {
  const { threadRef } = useActions();
  const fetched = useAtomValue(detailTarget(threadRef.environmentId, props.row.projectedItem));
  return <WorkRowDetail row={props.row} fetched={fetched} />;
}

function RunningCommandDetail({ row }: { readonly row: ThreadFeedActivity }) {
  const { threadRef } = useActions();
  const streams = useAtomValue(
    environmentServerConfigsAtom,
    (configs) =>
      configs.get(threadRef.environmentId)?.environment.capabilities.commandOutputStreaming ===
      true,
  );
  if (!streams)
    return row.fetchesDetail ? (
      <FetchedWorkRowDetail row={row} />
    ) : (
      <WorkRowDetail row={row} fetched={null} />
    );
  return (
    <>
      <WorkRowDetail row={row} fetched={null} streaming />
      <CommandOutput
        environmentId={threadRef.environmentId}
        threadId={row.projectedItem.sourceThreadId}
        itemId={row.projectedItem.sourceItemId}
      />
    </>
  );
}

/** A work row's expanded body: the call, then its full detail or fetched output (apps/mobile's). */
function QuotedQuestion({ text, compact = false }: { text: string; compact?: boolean }) {
  const theme = useTheme();
  return (
    <View layout={{ flexDirection: "row", gap: 8 }}>
      <View
        layout={{ width: 2, alignSelf: "stretch" }}
        style={{ background: theme.working, cornerRadius: 1 }}
      />
      <Text
        fontSize={13}
        color={theme.secondary}
        numberOfLines={compact ? 2 : 0}
        layout={{ flexShrink: 1 }}
      >
        {text}
      </Text>
    </View>
  );
}

function WorkRowDetail(props: {
  readonly row: ThreadFeedActivity;
  readonly fetched: DetailResult | null;
  readonly streaming?: boolean;
  readonly liveReasoningText?: string | null;
}) {
  const { row } = props;
  const m = useMessages();
  const { threadRef, workspaceRoot } = useActions();
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const fetched = props.fetched ?? AsyncResult.initial();
  const fetchedItem =
    AsyncResult.isSuccess(fetched) && fetched.value !== null ? (fetched.value.item ?? null) : null;
  const reasoning = row.projectedItem.item.type === "reasoning" ? row.projectedItem.item : null;
  if (reasoning) {
    const fetchedReasoning = fetchedItem?.type === "reasoning" ? fetchedItem : null;
    const text =
      fetchedReasoning !== null
        ? fetchedReasoning.text
        : (props.liveReasoningText ?? reasoning.text);
    const status =
      !row.fetchesDetail || fetchedReasoning !== null
        ? null
        : AsyncResult.isFailure(fetched)
          ? m(msg("Couldn't load output."))
          : AsyncResult.isSuccess(fetched)
            ? m(msg("Output is no longer available."))
            : m(msg("Loading output…"));
    return (
      <View layout={{ paddingLeft: 28, paddingTop: 4, paddingBottom: 4, gap: 6 }}>
        {text ? (
          <MessageMarkdown
            threadRef={threadRef}
            workspaceRoot={workspaceRoot}
            text={text}
            streaming={reasoning.streaming}
          />
        ) : null}
        {status ? <DetailText text={status} /> : null}
      </View>
    );
  }
  const isRead = toolGroupAction(row.workEntry) === "read";
  const shown = fetchedItem ?? row.projectedItem.item;
  const call =
    !isRead && shown.type === "command_execution"
      ? toolCallLines({ command: shown.input })
      : !isRead && shown.type === "dynamic_tool"
        ? toolCallLines({ args: shown.input })
        : shown.type === "file_search"
          ? toolCallLines({ args: { pattern: shown.pattern } })
          : shown.type === "web_search"
            ? toolCallLines({ args: { query: shown.patterns?.join(", ") } })
            : null;
  const fullDetail =
    !call && !(shown.type === "notification" && row.fetchesDetail)
      ? fetchedItem && !isRead
        ? formatItemFullDetail(row.projectedItem, fetchedItem)
        : row.getFullDetail()
      : null;
  const result = props.streaming ? null : threadToolResult(shown, isRead);
  const rawOutput = result?.text;
  const output =
    result?.preview ??
    (props.streaming || shown.type === "file_search" || shown.type === "web_search"
      ? null
      : fetchedItem
        ? fetchedItem.type === "notification"
          ? fetchedItem.summary
          : fullDetail
            ? null
            : m(msg("No output."))
        : AsyncResult.isFailure(fetched)
          ? m(msg("Couldn't load output."))
          : row.fetchesDetail
            ? AsyncResult.isSuccess(fetched)
              ? m(msg("Output is no longer available."))
              : m(msg("Loading output…"))
            : shown.type === "command_execution" &&
                shown.status === "completed" &&
                shown.savedOutputPath === undefined
              ? m(msg("No output."))
              : null);
  const exitCode =
    call && shown.type === "command_execution" && shown.exitCode != null ? shown.exitCode : null;
  const lines = call
    ? [
        call.command,
        ...(call.args ?? []).map(({ key, text, inlineJson }) =>
          !inlineJson && isJsonToolText(text) ? `${key}\n${text}` : `${key} ${text}`,
        ),
        call.argsText,
      ].filter((line): line is string => Boolean(line))
    : [];
  return (
    <View layout={{ paddingLeft: 28, paddingTop: 2, paddingBottom: 4, gap: 6 }}>
      {lines.map((line) => (
        <DetailText key={line} text={line} tone="foreground" />
      ))}
      {fullDetail && fullDetail !== rawOutput && !(isRead && result) ? (
        <DetailText text={fullDetail} />
      ) : null}
      {output ? <DetailText text={output} tone={rawOutput ? "foreground" : "muted"} /> : null}
      {AsyncResult.isFailure(fetched) ? (
        <Button
          tone="text"
          label={m(msg("Retry loading output"))}
          onPress={() =>
            appAtomRegistry.refresh(detailTarget(threadRef.environmentId, row.projectedItem))
          }
        />
      ) : null}
      {call?.command || rawOutput ? (
        <View
          layout={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            minHeight: 44,
            alignItems: "center",
          }}
        >
          {call?.command ? (
            <ToolCopyAction
              label={m(msg("Copy command"))}
              text={shown.type === "command_execution" ? shown.input : call.command}
            />
          ) : null}
          {rawOutput ? <ToolCopyAction label={m(msg("Copy output"))} text={rawOutput} /> : null}
          {rawOutput && rawOutput !== output ? (
            <Button
              tone="text"
              label={m(msg("View full output"))}
              onPress={() => navigation.push("ThreadToolOutput", { text: rawOutput })}
            />
          ) : null}
        </View>
      ) : null}
      {shown.type === "command_execution" && shown.savedOutputPath !== undefined ? (
        <CommandOutputNotice path={shown.savedOutputPath} />
      ) : null}
      {exitCode === null ? null : (
        <DetailText
          text={m(msg`Exit ${{ code: exitCode }}`)}
          tone={exitCode === 0 ? "muted" : "danger"}
        />
      )}
    </View>
  );
}

function ToolCopyAction(props: { text: string; label: string }) {
  const m = useMessages();
  const [copied, setCopied] = useState<{ text: string; until: number } | null>(null);
  const expired = useDeadlinePassed(copied?.until ?? null);
  return (
    <Button
      tone="text"
      label={copied?.text === props.text && !expired ? m(msg("Copied")) : props.label}
      onPress={() => {
        copyText(props.text);
        setCopied({ text: props.text, until: Date.now() + 1500 });
      }}
    />
  );
}

function CommandOutputNotice({ path }: { path: string | null }) {
  const m = useMessages();
  const [copied, setCopied] = useState(false);
  return (
    <View layout={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
      <DetailText text={m(msg("Output truncated"))} />
      {path ? (
        <Button
          tone="text"
          label={copied ? m(msg("Copied")) : m(msg("Copy log path"))}
          onPress={() => {
            copyText(path);
            setCopied(true);
            setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
          }}
        />
      ) : null}
    </View>
  );
}

function ErrorRow(props: { readonly row: ThreadFeedActivity }) {
  const theme = useTheme();
  const m = useMessages();
  const { copyWorkRow } = useActions();
  const item = props.row.projectedItem.item;
  if (item.type !== "error") return null;
  const warning = item.failure.class === "usage_limit";
  const resetAt = item.failure.resetAt;
  const resetTime = resetAt
    ? `${shortDateTimeFormat().format(new Date(resetAt))} (${shortDateTimeFormat().resolvedOptions().timeZone})`
    : null;
  const label = warning
    ? resetTime
      ? m(msg`Usage limit reached. Retry after ${{ resetTime }}.`)
      : m(msg("Usage limit reached."))
    : props.row.summary;
  const color = warning ? theme.warningForeground : theme.danger;
  const verificationUrl = item.failure.verificationUrl;
  const errorRow = (
    <Pressable
      onPress={() => {}}
      onLongPress={() => copyWorkRow({ row: props.row, fetchedItem: null, isRead: false })}
      layout={{ paddingTop: 4, paddingBottom: 4, gap: 2 }}
    >
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View layout={{ width: 20 }}>
          <Icon name="exclamationmark.circle" size={14} color={color} />
        </View>
        <Text fontSize={14} fontWeight="medium" color={color} layout={{ flex: 1 }}>
          {label}
        </Text>
        <Text fontSize={12} color={theme.muted}>
          {shortDateTimeFormat().format(new Date(props.row.createdAt))}
        </Text>
      </View>
      {warning ? null : (
        <Text fontSize={14} color={theme.foreground} layout={{ marginLeft: 26 }}>
          {item.failure.message}
        </Text>
      )}
    </Pressable>
  );
  return verificationUrl === undefined ? (
    errorRow
  ) : (
    <View>
      {errorRow}
      <View layout={{ flexDirection: "row", marginLeft: 26, paddingTop: 6, paddingBottom: 4 }}>
        <Button
          label={m(msg("Verify Google account"))}
          tone="secondary"
          compact
          onPress={() => openUrl(verificationUrl)}
        />
      </View>
    </View>
  );
}

/** Opens an agent's thread as its rows do: in the inspector where the layout has one, else pushed. */
function useOpenAgentThread() {
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const openInspectorPreview = useThreadInspectorPreviewOpener();
  return (target: SubagentThreadTarget, title: string) => {
    const { environmentId, threadId, linked } = target;
    if (linked !== undefined) {
      const params = { ...linked, environmentId, threadId, title };
      if (openInspectorPreview !== null) openInspectorPreview({ type: "linkedThread", ...params });
      else navigation.push("LinkedThread", params);
      return;
    }
    if (openInspectorPreview !== null) {
      openInspectorPreview({ type: "thread", environmentId, threadId, title });
    } else {
      navigation.push("Thread", { environmentId, threadId, title, subtitle: "" });
    }
  };
}

/** apps/mobile's ThreadReadWorkLogLink: the arrow on a thread-read row that opens the thread read. */
function ThreadReadLink(props: { readonly target: ScopedThreadRef }) {
  const theme = useTheme();
  const m = useMessages();
  const { threadRef } = useActions();
  const openLink = useThreadLinkPress(threadRef);
  return (
    <Pressable
      onPress={() => openLink(hostedThreadLink(props.target))}
      accessibilityTitle={m(msg("Open thread"))}
      layout={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="arrow.up.right" size={12} color={theme.iconSubtle} />
    </Pressable>
  );
}

const WorkRow = memo(function WorkRow(props: {
  readonly row: ThreadFeedActivity;
  readonly expanded: boolean;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { copyWorkRow, toggleRow, threadRef } = useActions();
  const { row, expanded } = props;
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);
  const copyFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyFeedbackTimerRef.current !== null) {
        clearTimeout(copyFeedbackTimerRef.current);
        copyFeedbackTimerRef.current = null;
      }
    };
  }, []);
  const copied = copiedRowId === row.id;
  const item = row.projectedItem.item;
  const liveReasoningText = useAtomValue(
    row.lifecycleStatus === "inProgress" && item.type === "reasoning" && item.streaming
      ? environmentThreadDetails.reasoningTextAtom(threadRef, item.id)
      : noStreamingText,
  );
  const mcpSignIn = useMcpSignIn(threadRef.environmentId, item);
  const openAgentThread = useOpenAgentThread();
  if (item.type === "error" && item.status === "failed") return <ErrorRow row={row} />;
  const workEntry =
    liveReasoningText !== null && liveReasoningText !== row.workEntry.detail
      ? { ...row.workEntry, detail: liveReasoningText }
      : row.workEntry;
  const tool = resolveWorkEntryToolPresentation(workEntry);
  // apps/mobile's thread-read row: named after the thread it read, with an arrow that opens it.
  const readTarget = threadReadTarget(item, threadRef.environmentId);
  const readTitle =
    readTarget === null
      ? null
      : appAtomRegistry
          .get(environmentThreadShells.threadShellAtom(readTarget.ref))
          ?.title.trim() || readTarget.title;
  // A finished agent's notice opens that agent's thread instead of expanding.
  const notifiedThreadId =
    item.type === "notification" ? notificationChildThreadId(item.source) : undefined;
  const answer = workEntry.questionAnswer;
  const history = answer
    ? getQuestionAnswerHistory(answer, userInputRequestQuestions(item), m)
    : null;
  const label = readTitle || (row.groupStandIn?.label ?? workEntryRowLabel(workEntry, expanded, m));
  const commandNotice =
    !expanded && item.type === "notification" && item.summary === label
      ? commandNotificationLabel(item)
      : undefined;
  const usageLimit =
    item.type === "error" && item.failure.class === "usage_limit" && item.status !== "completed";
  const destructive =
    item.type !== "system_notice" &&
    !usageLimit &&
    (row.icon === "alert" || row.icon === "warning");
  const failed = row.status === "failure";
  const toolIcon = tool?.icon;
  const icon = item.type === "reasoning" ? "brain" : (toolIcon ?? ACTIVITY_SYMBOL[row.icon]);
  const tone = usageLimit ? theme.warningForeground : destructive ? theme.closed : undefined;
  // A sign-in notice opens its sheet instead; signed in or turned off, it is an ordinary row again.
  const opensMcpSignIn = mcpSignIn !== null && !mcpSignIn.signedIn && !mcpSignIn.turnedOff;
  const canExpand = history
    ? history.fold
    : row.canExpand && notifiedThreadId === undefined && !opensMcpSignIn;
  const header = (
    <Pressable
      onPress={() => {
        if (notifiedThreadId !== undefined) {
          const target = { environmentId: threadRef.environmentId, threadId: notifiedThreadId };
          openAgentThread(
            target,
            appAtomRegistry.get(environmentThreadShells.threadShellAtom(target))?.title ?? "",
          );
        } else if (opensMcpSignIn) mcpSignIn.open();
        else if (canExpand) toggleRow(row.id, row.groupStandIn?.groupId);
      }}
      onLongPress={() => {
        const cached =
          expanded && row.fetchesDetail
            ? appAtomRegistry.get(detailTarget(threadRef.environmentId, row.projectedItem))
            : null;
        const fetchedItem =
          cached !== null && AsyncResult.isSuccess(cached) && cached.value !== null
            ? (cached.value.item ?? null)
            : item.type === "reasoning" &&
                liveReasoningText !== null &&
                liveReasoningText !== item.text
              ? { ...item, text: liveReasoningText }
              : null;
        copyWorkRow(
          {
            row,
            fetchedItem,
            isRead: toolGroupAction(row.workEntry) === "read",
          },
          (copiedId) => {
            if (!mountedRef.current) return;
            setCopiedRowId(copiedId);
            if (copyFeedbackTimerRef.current !== null) {
              clearTimeout(copyFeedbackTimerRef.current);
            }
            copyFeedbackTimerRef.current = setTimeout(() => {
              copyFeedbackTimerRef.current = null;
              if (mountedRef.current) {
                setCopiedRowId((current) => (current === copiedId ? null : current));
              }
            }, COPY_FEEDBACK_MS);
          },
        );
      }}
      layout={
        history
          ? {
              alignSelf:
                item.type === "user_input_request" && item.answeredBy ? "flex-start" : "flex-end",
              maxWidth: "85%",
              paddingHorizontal: 14,
              paddingVertical: 10,
              marginVertical: 6,
              gap: 7,
            }
          : readTarget !== null && readTitle
            ? WORK_READ_ROW
            : WORK_TOGGLE_ROW
      }
      style={history ? { background: theme.groupedCard, cornerRadius: 16 } : undefined}
    >
      {history ? (
        <>
          {history.fold && !expanded ? (
            <>
              <QuotedQuestion text={label} compact />
              <Text fontSize={15} color={theme.foreground} numberOfLines={4}>
                {history.preview}
              </Text>
            </>
          ) : (
            history.entries.map(({ id, question, text, attachments }) => (
              <View key={id} layout={{ gap: 6 }}>
                {question ? <QuotedQuestion text={question} /> : null}
                {text ? (
                  <Text fontSize={15} color={theme.foreground}>
                    {text}
                  </Text>
                ) : null}
                {attachments.map((attachment) => (
                  <Text key={attachment.id} fontSize={14} color={theme.foreground}>
                    {attachment.name}
                  </Text>
                ))}
              </View>
            ))
          )}
        </>
      ) : row.live && !expanded ? (
        <ShimmerWorkContent active label={label} icon={icon} iconSlot />
      ) : (
        <>
          <View layout={ICON_SLOT}>
            <Icon
              name={icon}
              size={14}
              color={tone ?? (failed ? colorWithAlpha(theme.danger, 0x66 / 255) : theme.iconSubtle)}
            />
          </View>
          {commandNotice ? (
            <View layout={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
              <Text
                fontSize={14}
                color={tone ?? theme.muted}
                numberOfLines={1}
                layout={FLEX_SHRINK}
              >
                {commandNotice.label}
              </Text>
              <Text fontSize={14} color={tone ?? theme.muted} numberOfLines={1}>
                {commandNotice.suffix}
              </Text>
            </View>
          ) : (
            <Text
              fontSize={14}
              color={tone ?? theme.muted}
              numberOfLines={expanded ? 0 : 1}
              layout={FLEX_ONE}
            >
              {label}
            </Text>
          )}
        </>
      )}
      {copied ? (
        <Text fontSize={10} fontWeight="medium" color={theme.online}>
          {m(msg("Copied"))}
        </Text>
      ) : mcpSignIn !== null ? (
        <Text
          fontSize={14}
          fontWeight="medium"
          color={
            mcpSignIn.signedIn ? theme.online : mcpSignIn.turnedOff ? theme.muted : theme.primary
          }
        >
          {mcpSignIn.signedIn
            ? m(msg("Signed in"))
            : mcpSignIn.turnedOff
              ? m(msg("Turned off"))
              : m(msg("Sign in"))}
        </Text>
      ) : null}
      {failed ? (
        <Icon name="xmark" size={11} color={colorWithAlpha(theme.danger, 0x66 / 255)} />
      ) : null}
      {history ? (
        history.fold ? (
          <Text fontSize={12} color={theme.secondary}>
            {expanded ? m(msg("Show less")) : m(msg("Show more"))}
          </Text>
        ) : null
      ) : (
        <View layout={CHEVRON_SLOT}>
          {canExpand ? <Chevron expanded={expanded} collapsed="down" size={11} /> : null}
        </View>
      )}
    </Pressable>
  );
  return (
    <View>
      {readTarget !== null && readTitle ? (
        // Beside the row, not inside it: a tap on the arrow must not also expand the row.
        <View layout={WORK_READ_OUTER}>
          {header}
          <ThreadReadLink target={readTarget.ref} />
        </View>
      ) : (
        header
      )}
      {!expanded || history ? null : row.projectedItem.item.type === "command_execution" &&
        row.lifecycleStatus === "inProgress" ? (
        <RunningCommandDetail row={row} />
      ) : row.fetchesDetail ? (
        <FetchedWorkRowDetail row={row} />
      ) : (
        <WorkRowDetail row={row} fetched={null} liveReasoningText={liveReasoningText} />
      )}
    </View>
  );
});

function ProposedPlan(props: { readonly planId: string; readonly markdown: string }) {
  const theme = useTheme();
  const m = useMessages();
  const { threadRef, workspaceRoot, canQuote, onQuote } = useActions();
  const onCite = useCiteSelection(MessageId.make(props.planId));
  const canWrite = useAtomValue(
    projectEnvironment.writeFile.permissionAtom(threadRef.environmentId),
  );
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [lastPath, setLastPath] = useState("plan.md");
  const contents = `${props.markdown.trimEnd()}\n`;

  const save = async (entered: string) => {
    const relativePath = entered.trim();
    if (!canWrite || !workspaceRoot || inFlight.current) return;
    if (!relativePath) {
      alert(mNow(msg("Enter a workspace path")), "");
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setLastPath(relativePath);
    const result = await runAtomCommand(
      appAtomRegistry,
      projectEnvironment.writeFile,
      {
        environmentId: threadRef.environmentId,
        input: { cwd: workspaceRoot, relativePath, contents },
      },
      { reportFailure: false },
    ).finally(() => {
      inFlight.current = false;
      setSaving(false);
    });
    if (result._tag === "Success") {
      alert(mNow(msg("Plan saved to workspace")), result.value.relativePath);
    } else if (!isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      alert(mNow(msg("Could not save plan")), errorDisplayMessage(error, mNow) ?? String(error));
    }
  };

  return (
    <View layout={{ paddingLeft: 16, paddingRight: 16, paddingBottom: 12 }}>
      <View
        layout={{ gap: 12, padding: 16, borderWidth: 1 }}
        style={{ background: theme.cardAlt, cornerRadius: 20, borderColor: theme.border }}
      >
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text fontSize={16} fontWeight="bold" color={theme.foreground} layout={{ flex: 1 }}>
            {proposedPlanTitle(props.markdown) ?? m(msg("Proposed plan"))}
          </Text>
          <CopyButton text={contents} size={30} title={m(msg("Copy plan"))} />
          {canQuote ? (
            <Pressable
              onPress={() =>
                openQuoteAssistantMessageSheet({
                  environmentId: threadRef.environmentId,
                  threadId: threadRef.threadId,
                  messageId: MessageId.make(props.planId),
                  markdown: stripDisplayedPlanMarkdown(props.markdown),
                  onCite: onQuote,
                })
              }
              accessibilityTitle={m(msg("Quote message"))}
              layout={COPY_LAYOUT_30}
            >
              <Icon name="text.bubble" size={13} color={theme.iconSubtle} />
            </Pressable>
          ) : null}
        </View>
        <MessageMarkdown
          threadRef={threadRef}
          workspaceRoot={workspaceRoot}
          onCite={onCite}
          text={stripDisplayedPlanMarkdown(props.markdown)}
        />
        <View layout={{ flexDirection: "row" }}>
          <Button
            label={saving ? m(msg("Saving...")) : m(msg("Save to workspace"))}
            tone="secondary"
            compact
            disabled={!canWrite || !workspaceRoot || saving}
            onPress={() => {
              void prompt({
                title: m(msg("Save plan to workspace")),
                initialValue: lastPath,
                confirmText: m(msg({ context: "verb, confirm button" })`Save`),
              }).then((entered) => {
                if (entered !== undefined) void save(entered);
              });
            }}
          />
        </View>
      </View>
    </View>
  );
}

function AgentMark(props: {
  item: Extract<OrchestrationV2ProjectedTurnItem["item"], { type: "subagent" }>;
}) {
  const { threadRef } = useActions();
  return (
    <SubagentProviderMark
      provider={useSubagentProvider(threadRef.environmentId, props.item)}
      size={16}
    />
  );
}

function Subagents({
  entry,
}: {
  readonly entry: Extract<ThreadFeedEntry, { type: "activity-group" }>;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { threadRef, toggleGroup } = useActions();
  const openAgentThread = useOpenAgentThread();
  const toggle = entry.agentToggle;
  const agents = entry.activities.flatMap(({ projectedItem }) =>
    projectedItem.item.type === "subagent" ? [projectedItem.item] : [],
  );
  const reach = useLinkedThreadReach(threadRef.environmentId, agents);
  return (
    <View layout={ACTIVITY_GROUP_END}>
      {agents.map((agent) => {
        const target = subagentThreadTarget(
          agent,
          threadRef.environmentId,
          reach.ownConnection,
          reach.isLinked,
        );
        const presentation = resolveSubagentRowPresentation(agent, target !== null, m);
        return (
          <Pressable
            key={agent.id}
            onPress={() => {
              if (target) openAgentThread(target, presentation.title);
            }}
            layout={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <View layout={ICON_SLOT}>
              <AgentMark item={agent} />
            </View>
            <Text
              fontSize={14}
              fontWeight="medium"
              color={theme.foreground}
              numberOfLines={1}
              iosRenderer="label"
              layout={{ flex: 1 }}
            >
              {presentation.title}
            </Text>
            <Text fontSize={12} color={theme.muted} numberOfLines={1} iosRenderer="label">
              {presentation.statusLabel}
            </Text>
            <SubagentStatusDot tone={presentation.tone} />
          </Pressable>
        );
      })}
      {toggle ? (
        <Pressable
          onPress={() => toggleGroup(toggle.groupId)}
          layout={{ minHeight: 44, justifyContent: "center", paddingLeft: 26 }}
        >
          <Text fontSize={14} color={theme.muted} iosRenderer="label">
            {toggle.expanded
              ? m(msg("Show less"))
              : m(
                  msg`${plural({ count: toggle.count }, { one: part`Show ${{ count: toggle.count }} more`, other: part`Show ${{ count: toggle.count }} more` })}`,
                )}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ContextDivider(props: {
  readonly label: string;
  readonly failed: boolean;
  readonly active: boolean;
}) {
  const theme = useTheme();
  const color = props.failed ? theme.danger : theme.muted;
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 8,
        paddingBottom: 8,
      }}
    >
      <View layout={{ flex: 1, height: 1 }} style={{ background: theme.separator }} />
      <Icon
        name={props.failed ? "exclamationmark.circle" : "arrow.down.right.and.arrow.up.left"}
        size={12}
        color={theme.iconSubtle}
      />
      <ContextDividerLabel label={props.label} color={color} active={props.active} />
      <View layout={{ flex: 1, height: 1 }} style={{ background: theme.separator }} />
    </View>
  );
}

const ActivityGroup = memo(function ActivityGroup(props: {
  readonly row: TimelineRow;
  readonly entry: Extract<ThreadFeedEntry, { type: "activity-group" }>;
}) {
  const { entry } = props;
  const m = useMessages();
  const { threadRef } = useActions();
  const first = entry.activities[0];
  if (first === undefined) return null;
  const expanded = new Set(props.row.expandedRowIds);
  const item = first.projectedItem.item;
  if (isContextHandoffActivityGroup(entry)) {
    return (
      <ThreadHandoffRow
        environmentId={threadRef.environmentId}
        projectedItem={first.projectedItem}
      />
    );
  }
  if (isAgentRequestActivityGroup(entry)) {
    return (
      <AgentRequestCard
        environmentId={threadRef.environmentId}
        projectedItem={first.projectedItem}
      />
    );
  }
  if (item.type === "proposed_plan")
    return <ProposedPlan planId={item.id} markdown={item.markdown} />;
  if (item.type === "subagent") {
    return <Subagents entry={entry} />;
  }
  if (isContextCompactionActivityGroup(entry)) {
    const failure =
      item.type === "compaction" && item.status === "failed" ? item.summary?.trim() : undefined;
    return (
      <ContextDivider
        label={
          failure
            ? `${first.summary} · ${failure}`
            : props.row.compactionActive
              ? m(msg("Compacting context"))
              : first.summary
        }
        failed={item.status === "failed"}
        active={props.row.compactionActive}
      />
    );
  }
  return (
    <View layout={entry.continuesWorkLog ? ACTIVITY_GROUP_CONT : ACTIVITY_GROUP_END}>
      {entry.activities.map((activity) => (
        <WorkRow key={activity.id} row={activity} expanded={expanded.has(activity.id)} />
      ))}
    </View>
  );
});

const SYNC_DIMMED_STYLE = { opacity: 0.76 } as const;
const UNDIMMED_STYLE = { opacity: 1 } as const;

/** One timeline cell, as apps/mobile's renderFeedEntry draws each entry kind. */
export const TimelineEntry = memo(function TimelineEntry(props: { readonly row: TimelineRow }) {
  const theme = useTheme();
  const m = useMessages();
  const { rowViews } = useActions();
  const { entry } = props.row;
  const viewRef = useRef<ViewRef | null>(null);
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (view === null) return;
    rowViews.set(entry.id, view);
    return () => {
      if (rowViews.get(entry.id) === view) rowViews.delete(entry.id);
    };
  }, [rowViews, entry.id]);
  useRowArrival(viewRef, entry.id, entry.type === "message" && entry.message.role === "user");
  // Always wrapped, so a sync that starts or ends does not rebuild the cell.
  return (
    <View ref={viewRef} style={props.row.dimmed ? SYNC_DIMMED_STYLE : UNDIMMED_STYLE}>
      {props.row.groupStart ? (
        <Text fontSize={12} color={theme.muted} textAlign="center" layout={{ paddingVertical: 12 }}>
          {conversationGroupLabel(props.row.groupStart, formatMessageTimestamp, m)}
        </Text>
      ) : null}
      {props.row.startsNewMessages ? <NewMessagesLine /> : null}
      <TimelineEntryContent row={props.row} />
    </View>
  );
});

const NEW_MESSAGES_LINE = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingHorizontal: 16,
  paddingVertical: 12,
} as const;
const RULE = { flex: 1, height: 1 } as const;

function NewMessagesLine() {
  const theme = useTheme();
  const m = useMessages();
  const rule = { background: colorWithAlpha(theme.primaryText, 0.25) };
  return (
    <View layout={NEW_MESSAGES_LINE}>
      <View layout={RULE} style={rule} />
      <Text fontSize={12} fontWeight="medium" color={theme.primaryText}>
        {m(msg("New messages"))}
      </Text>
      <View layout={RULE} style={rule} />
    </View>
  );
}

function TimelineEntryContent(props: { readonly row: TimelineRow }) {
  const { entry } = props.row;
  switch (entry.type) {
    case "message":
      if (entry.message.role !== "user") {
        return (
          <AssistantMessage
            entry={entry}
            showMeta={props.row.showAssistantMeta}
            receipt={props.row.receipt}
            receiptOpen={props.row.expandedRowIds.includes(messageFoldRowId(entry.message.id))}
          />
        );
      }
      if (isAutomationMessage(entry.message)) {
        return (
          <AutomationMessage
            entry={entry}
            expanded={props.row.expandedRowIds.includes(messageFoldRowId(entry.message.id))}
          />
        );
      }
      return (
        <UserMessage
          entry={entry}
          continuesMcp={props.row.continuesMcp === true}
          expanded={props.row.expandedRowIds.includes(messageFoldRowId(entry.message.id))}
        />
      );
    case "run-fold":
      return (
        <RunFold
          entry={entry}
          foldLoadFailed={props.row.foldLoadFailed}
          worktreeSetupFold={props.row.worktreeSetupFold}
        />
      );
    case "thinking":
      return <ThinkingRow entry={entry} />;
    case "chat-presence":
      return <ChatPresenceRow entry={entry} />;
    case "work-toggle":
      return <WorkToggle entry={entry} />;
    case "thoughts":
      return <ThoughtsRow entry={entry} />;
    case "activity-group":
      return <ActivityGroup row={props.row} entry={entry} />;
    case "sent-message":
      return (
        <SentMessageEntry itemId={entry.itemId} text={entry.text} createdAt={entry.createdAt} />
      );
    case "viewed-images":
      return (
        <ViewedImagesEntry entry={entry} expanded={props.row.expandedRowIds.includes(entry.id)} />
      );
    case "html-render":
      return <HtmlRenderEntry entry={entry} />;
    case "home-widget":
      return <HomeWidgetEntry widgetId={entry.widgetId} />;
    case "mcp-app":
      return <McpAppEntry entry={entry} />;
  }
}

function SentMessageEntry(props: {
  readonly itemId: string;
  readonly text: string;
  readonly createdAt: string;
}) {
  const theme = useTheme();
  const { threadRef, workspaceRoot, canQuote, onQuote } = useActions();
  const m = useMessages();
  const onCite = useCiteSelection(MessageId.make(props.itemId));
  const hasText = props.text.trim().length > 0;
  return (
    <View layout={SENT_MESSAGE_OUTER}>
      <MessageMarkdown
        threadRef={threadRef}
        workspaceRoot={workspaceRoot}
        onCite={onCite}
        text={props.text}
      />
      {hasText ? (
        <View layout={ASSISTANT_META_LAYOUT}>
          <CopyButton text={props.text} size={30} />
          {canQuote ? (
            <Pressable
              onPress={() =>
                openQuoteAssistantMessageSheet({
                  environmentId: threadRef.environmentId,
                  threadId: threadRef.threadId,
                  messageId: MessageId.make(props.itemId),
                  markdown: props.text,
                  onCite: onQuote,
                })
              }
              accessibilityTitle={m(msg("Quote message"))}
              layout={COPY_LAYOUT_30}
            >
              <Icon name="text.bubble" size={13} color={theme.iconSubtle} />
            </Pressable>
          ) : null}
          <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
            {formatMessageTime(props.createdAt)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function ViewedImagesEntry(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "viewed-images" }>;
  readonly expanded: boolean;
}) {
  const { threadRef, toggleRow } = useActions();
  const chatMode = useAtomValue(preferencesAtom, (p) => p.toolCallVisibility === "chat");
  const { id, images } = props.entry;
  return chatMode ? (
    <ImageAlbum
      threadRef={threadRef}
      images={images}
      expanded={props.expanded}
      onToggle={() => toggleRow(id)}
    />
  ) : (
    <ViewedImages threadRef={threadRef} images={images} />
  );
}

function HtmlRenderEntry(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "html-render" }>;
}) {
  const { threadRef } = useActions();
  return (
    <TimelineHtmlRender
      key={props.entry.render.attachmentId}
      environmentId={threadRef.environmentId}
      threadId={threadRef.threadId}
      render={props.entry.render}
    />
  );
}

function HomeWidgetEntry(props: { readonly widgetId: string }) {
  const { threadRef } = useActions();
  return <HomeWidgetCard environmentId={threadRef.environmentId} widgetId={props.widgetId} />;
}

function McpAppEntry(props: { readonly entry: Extract<ThreadFeedEntry, { type: "mcp-app" }> }) {
  const { threadRef } = useActions();
  const { entry } = props;
  return (
    <TimelineMcpApp
      key={entry.app.attachmentId}
      environmentId={threadRef.environmentId}
      threadId={entry.sourceThreadId}
      conversationThreadId={threadRef.threadId}
      itemId={entry.itemId}
      revision={entry.revision}
      app={entry.app}
    />
  );
}

/** Pending guest message row rendered at the bottom of the feed with attachments. */
export function PendingGuestMessageRow(props: {
  readonly guestName: string;
  readonly message: ThreadGuestMessage;
}) {
  const { threadRef } = useActions();
  // Inside the pending bubble's 14 pt padding and 1 pt border.
  const mediaWidth = Math.max(0, useTimelineEmbedWidth() - 40 - 30);
  return (
    <ThreadGuestPendingMessage
      threadRef={threadRef}
      guestName={props.guestName}
      message={props.message}
      renderAttachments={(attachments) => {
        if (attachments.length === 0) return null;
        const media = attachments.filter(isMediaAttachment);
        return (
          <View layout={{ gap: 6, alignItems: "flex-end" }}>
            {media.length > 0 ? (
              <UserMessageMedia threadRef={threadRef} attachments={media} maxWidth={mediaWidth} />
            ) : null}
            {attachments
              .filter((attachment) => !isMediaAttachment(attachment))
              .map((attachment) => (
                <AttachmentFileCard
                  key={attachment.id}
                  threadRef={threadRef}
                  attachment={attachment}
                  maxWidth={mediaWidth}
                />
              ))}
          </View>
        );
      }}
    />
  );
}

/** apps/mobile's ThreadFeedLoadEarlierControl. */
export function LoadEarlier(props: {
  readonly loading: boolean;
  readonly error: string | null;
  readonly hasMore: boolean;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { loadEarlier } = useActions();
  return (
    <View layout={{ alignItems: "center", gap: 6, paddingTop: 8, paddingBottom: 12 }}>
      {props.hasMore ? (
        <View>
          <Button
            label={
              props.loading ? m(msg("Loading earlier activity…")) : m(msg("Load earlier activity"))
            }
            icon="chevron.up"
            disabled={props.loading}
            onPress={loadEarlier}
          />
        </View>
      ) : null}
      {props.error === null ? null : (
        <Text fontSize={12} color={theme.iconSubtle} textAlign="center">
          {props.error}
        </Text>
      )}
    </View>
  );
}
