import { ScheduledTaskId } from "@novnski/contracts/baseSchemas";
import type { ChatAttachment, ChatFileAttachment } from "@novnski/contracts/chatAttachment";
import type {
  ComposerContextRecord,
  GuestMessageAttribution,
  OrchestrationMessageContext,
  ReviewCommentContextRecord,
} from "@novnski/contracts/composerContext";
import type {
  OrchestrationV2Actor,
  OrchestrationV2CreationSource,
  OrchestrationV2IdleCompaction,
  OrchestrationV2TurnItem,
  OrchestrationV2UserMessageInputIntent,
} from "@novnski/contracts/orchestrationV2";
import {
  collectComposerContextReferences,
  isAttachmentOnlyBootstrapPrompt,
  replaceComposerContextReferences,
} from "@novnski/shared/composerContextReferences";
import { filePreviewKind } from "@novnski/shared/filePreview";
import { imageMimeType } from "@novnski/shared/image";
import { isFileQuoteReviewComment } from "@novnski/shared/reviewCommentFormat";
import { voiceMessageDuration } from "@novnski/shared/speech";
import { videoMimeType } from "@novnski/shared/video";
import { type M, mSource, msg } from "gt-i18n";

/** The working row while Acvila's own compaction runs. */
export const IDLE_COMPACTING_LABELS = {
  beforeCacheExpires: msg("Compacting before the cache expires…"),
  onReturn: msg("Compacting…"),
} satisfies Record<OrchestrationV2IdleCompaction, string>;

/** Leads the finished compaction's token counts, in place of "Context compacted". */
export const IDLE_COMPACTION_TITLES = {
  beforeCacheExpires: msg("Auto-compacted before cache expiry"),
  onReturn: msg("Context compacted before sending"),
} satisfies Record<OrchestrationV2IdleCompaction, string>;

const LEGACY_AUTOMATION_PREFIX = /^\[Triggered by schedule task: [^\r\n]+\]\r?\n\r?\n/;
const LEGACY_AUTOMATION_MESSAGE_ID = /^scheduled-task-message:(.+):\d+:(?:scheduled|manual)$/;

/** A recording shown as a player already has a visible attachment. Hide its inline file reference. */
export function withoutVoiceReferences(
  text: string,
  context: OrchestrationMessageContext | undefined,
  attachments: readonly { readonly id: string }[],
): string {
  const ids = context?.records.flatMap((record) =>
    record.kind === "file" &&
    "attachmentId" in record &&
    voiceMessageDuration(record) !== null &&
    attachments.some((attachment) => attachment.id === record.attachmentId)
      ? [record.contextId]
      : [],
  );
  if (!ids?.length) return text;
  let result = "";
  let cursor = 0;
  for (const ref of collectComposerContextReferences(text)) {
    if (!ids.includes(ref.contextId)) continue;
    result += text.slice(cursor, ref.start);
    cursor = ref.end;
    if (text[cursor] === " " && (!result || result.endsWith(" "))) cursor++;
    if (cursor === text.length && result.endsWith(" ")) result = result.slice(0, -1);
  }
  return result + text.slice(cursor);
}

export function fileQuotePreview(record: ReviewCommentContextRecord) {
  // A selection within an excerpt can have a zero-based index relative to that excerpt.
  const firstLine = Number(/^L(\d+)/u.exec(record.rangeLabel)?.[1]) || record.startIndex + 1;
  const lines = record.diff.split(/\r?\n/, 2).map((text, offset) => ({
    number: firstLine + offset,
    text,
  }));
  return {
    lines,
    code: lines.some((line) => line.text.length > 1_000)
      ? null
      : lines.map((line) => line.text).join("\n"),
  };
}

export function splitUserMessageFileQuotes(
  source: string,
  records?: readonly ComposerContextRecord[],
) {
  const quotes: { record: ReviewCommentContextRecord; start: number }[] = [];
  if (!records?.some((record) => record.kind === "review-comment")) {
    return { text: source, quotes };
  }
  let text = "";
  let cursor = 0;
  for (const ref of collectComposerContextReferences(source)) {
    if (ref.kind !== "review-comment") continue;
    const record = records.find((item) => item.contextId === ref.contextId);
    if (
      record?.kind !== "review-comment" ||
      !("sectionId" in record) ||
      record.pullRequest ||
      !isFileQuoteReviewComment(record)
    ) {
      continue;
    }
    quotes.push({ record, start: ref.start });
    text += source.slice(cursor, ref.start);
    cursor = ref.end;
    if (source[cursor] === " " && (!text || text.endsWith(" "))) cursor++;
  }
  return { text: text + source.slice(cursor), quotes };
}

export function resolveUserMessageFileCards(message: {
  readonly text: string;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly context?: OrchestrationMessageContext | undefined;
}): ReadonlyArray<ChatFileAttachment> | null {
  const files = message.attachments.filter(
    (attachment): attachment is ChatFileAttachment =>
      attachment.type === "file" &&
      imageMimeType(attachment) === null &&
      videoMimeType(attachment) === null &&
      filePreviewKind(attachment) !== "audio",
  );
  if (files.length === 0 || files.length !== message.attachments.length) return null;
  const fileIds = new Set(files.map((file) => file.id));
  const remaining = replaceComposerContextReferences(message.text, (reference) => {
    const record = message.context?.records.find((item) => item.contextId === reference.contextId);
    return reference.kind === "file" &&
      record?.kind === "file" &&
      "attachmentId" in record &&
      fileIds.has(record.attachmentId)
      ? ""
      : reference.label || reference.kind;
  });
  return remaining.trim() === "" ? files : null;
}

export function resolveUserMessagePresentation(message: {
  readonly id?: string;
  readonly role: string;
  readonly text: string;
  readonly createdBy?: OrchestrationV2Actor;
  readonly creationSource?: OrchestrationV2CreationSource;
  readonly scheduledTaskId?: ScheduledTaskId | undefined;
  readonly context?: { readonly guest?: GuestMessageAttribution | undefined } | undefined;
}): {
  readonly text: string;
  readonly attribution: "automation" | "agent" | "acvila" | "guest" | null;
  readonly scheduledTaskId: ScheduledTaskId | undefined;
  /** Set when `attribution` is "guest". */
  readonly guestName?: string;
} {
  if (message.role !== "user") {
    return { text: message.text, attribution: null, scheduledTaskId: undefined };
  }
  // The stored text names the guest for the agent; people see the guest's own words.
  const guest = message.context?.guest;
  if (guest !== undefined) {
    return {
      text: guest.text,
      attribution: "guest",
      scheduledTaskId: undefined,
      guestName: guest.name,
    };
  }
  if (message.scheduledTaskId !== undefined) {
    return {
      text: message.text,
      attribution: "automation",
      scheduledTaskId: message.scheduledTaskId,
    };
  }
  const legacyPrefix = LEGACY_AUTOMATION_PREFIX.exec(message.text);
  const legacyTaskId = legacyPrefix
    ? LEGACY_AUTOMATION_MESSAGE_ID.exec(message.id ?? "")?.[1]
    : undefined;
  if (legacyPrefix !== null && (legacyTaskId !== undefined || message.createdBy === "agent")) {
    return {
      text: message.text.slice(legacyPrefix[0].length),
      attribution: "automation",
      scheduledTaskId: legacyTaskId === undefined ? undefined : ScheduledTaskId.make(legacyTaskId),
    };
  }
  return {
    // The agent needs words to start a turn; people sent only the attachments.
    text: isAttachmentOnlyBootstrapPrompt(message.text) ? "" : message.text,
    attribution:
      message.createdBy !== "agent"
        ? null
        : message.creationSource === "server"
          ? "acvila"
          : "agent",
    scheduledTaskId: undefined,
  };
}

type GroupableUserMessage = Parameters<typeof resolveUserMessagePresentation>[0] & {
  readonly inputIntent?: OrchestrationV2UserMessageInputIntent | undefined;
  readonly runId?: string | null;
  readonly senderThreadId?: string;
  readonly linkedSender?: { readonly threadId: string; readonly environmentId: string };
  readonly projectedItem?: { readonly item: Pick<OrchestrationV2TurnItem, "status"> } | undefined;
};

export function isMcpMessage(message: GroupableUserMessage) {
  return (
    message.creationSource === "mcp" &&
    resolveUserMessagePresentation(message).attribution === "agent"
  );
}

// A short opening paragraph makes a complete preview. Let the regular fold handle long blocks.
export function mcpMessagePreview(text: string): string | null {
  if (text.length <= 480) return null;
  const opening = text.slice(0, Math.min(320, text.length / 2));
  const end = opening.search(/\r?\n[ \t]*\r?\n/);
  return end > 0 ? opening.slice(0, end) : null;
}

function joinsMcpMessage(
  message: GroupableUserMessage,
  neighbor: GroupableUserMessage | undefined,
) {
  if (!neighbor || !isMcpMessage(neighbor)) return false;
  const delivered = (item: GroupableUserMessage) => {
    const status = item.projectedItem?.item.status;
    return status !== "pending" && status !== "failed" && status !== "cancelled";
  };
  return (
    delivered(message) &&
    delivered(neighbor) &&
    message.runId === neighbor.runId &&
    message.inputIntent === neighbor.inputIntent &&
    message.senderThreadId === neighbor.senderThreadId &&
    message.linkedSender?.threadId === neighbor.linkedSender?.threadId &&
    message.linkedSender?.environmentId === neighbor.linkedSender?.environmentId
  );
}

export function isSteerIntent(intent: OrchestrationV2UserMessageInputIntent | undefined) {
  return intent === "steer" || intent === "promoted_queued_to_steer";
}

/** What the label on a user message says about its delivery, or null for no label. */
export function resolveUserMessageDelivery(input: {
  readonly intent: OrchestrationV2UserMessageInputIntent | undefined;
  readonly status: OrchestrationV2TurnItem["status"] | undefined;
  readonly continuesSteer: boolean;
}): {
  readonly isSteer: boolean;
  readonly state: "unread" | "cancelled" | "failed" | "delivered";
} | null {
  const isSteer = isSteerIntent(input.intent);
  // A queued message whose turn could not start is failed.
  if (input.status === "failed") return { isSteer, state: "failed" };
  if (!isSteer) return null;
  if (input.status === "cancelled") return { isSteer, state: "cancelled" };
  if (input.continuesSteer) return null;
  return { isSteer, state: input.status === "pending" ? "unread" : "delivered" };
}

export function resolveUserMessageGrouping(
  message: GroupableUserMessage | undefined,
  previous: GroupableUserMessage | undefined,
  next: GroupableUserMessage | undefined,
) {
  const isOwnMessage = (value: GroupableUserMessage | undefined) =>
    value?.role === "user" && resolveUserMessagePresentation(value).attribution === null;
  const isSteer = (value: GroupableUserMessage | undefined) => isSteerIntent(value?.inputIntent);
  const mcp = message && isMcpMessage(message);
  const own = !mcp && isOwnMessage(message);
  const groupedWithPrevious = mcp
    ? joinsMcpMessage(message, previous)
    : own && isOwnMessage(previous);
  return {
    groupedWithPrevious,
    groupedWithNext: mcp ? joinsMcpMessage(message, next) : own && isOwnMessage(next),
    continuesSteer: groupedWithPrevious && isSteer(message) && isSteer(previous),
  };
}

interface UserMessageIntentBadgePresentation {
  readonly label: string | null;
  readonly problemLabel?: string;
  readonly accessibilityLabel: string;
}

export function resolveUserMessageIntentBadge(
  intent: OrchestrationV2UserMessageInputIntent | undefined,
  delivery: ReturnType<typeof resolveUserMessageDelivery>,
  resolve: M = mSource,
  chatMode = false,
): UserMessageIntentBadgePresentation | null {
  // As in a messenger, a read message needs no mark; only waiting or a failure does.
  if (delivery === null || (chatMode && delivery.state === "delivered")) return null;
  const label =
    delivery.isSteer && !chatMode
      ? resolve(msg({ context: "badge, message sent into the running turn" })`Steer`)
      : null;
  switch (delivery.state) {
    case "failed": {
      const notSent = resolve(msg("Not sent"));
      return { label, problemLabel: notSent, accessibilityLabel: notSent };
    }
    case "cancelled":
      return {
        label,
        problemLabel: resolve(msg({ context: "steer status" })`Cancelled`),
        accessibilityLabel: resolve(
          msg("Stopped before the agent confirmed reading this. It may not have been delivered."),
        ),
      };
    case "unread":
      return {
        label: chatMode
          ? resolve(msg("Waiting to be read"))
          : resolve(msg("Steer · waiting to be read")),
        accessibilityLabel: resolve(
          msg("Steer waiting for the agent to read it after the running command finishes"),
        ),
      };
    case "delivered":
      return {
        label,
        accessibilityLabel: resolve(
          intent === "promoted_queued_to_steer"
            ? msg("Originally queued, then promoted to steer the active turn")
            : msg("Steered the active turn"),
        ),
      };
  }
}
