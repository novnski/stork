import type { ChatAttachment } from "@novnski/contracts/chatAttachment";
import type { AssetImageDimensions } from "@novnski/contracts/assets";
import type { RunId, ThreadId, TurnItemId } from "@novnski/contracts/baseSchemas";
import type {
  OrchestrationV2ProjectedTurnItem,
  OrchestrationV2ThreadShell,
  OrchestrationV2TurnItem,
} from "@novnski/contracts/orchestrationV2";
import { graphemePrefix } from "@novnski/shared/graphemes";
import { collectToolFilePaths } from "@novnski/shared/toolActivity";
import { dynamicToolTitle } from "@novnski/shared/toolActivityCopy";
import {
  htmlRenderFromToolItem,
  mcpAppFromToolItem,
  sentMessageFromToolItem,
} from "@novnski/shared/toolOutput";
import * as DateTime from "effect/DateTime";
import { mSource, msg, part, plural, type M } from "gt-i18n";

import { turnItemDetailRevision, turnItemOutputText } from "./itemDetail.ts";
import { turnItemIsWorkspacePreparation } from "../state/turnItemPresentation.ts";
import { isSteerIntent } from "../userMessage.ts";
import { commandDisplayText, commandProgramName } from "./commandLabel.ts";
import {
  callCountLabel,
  liveThoughtLine,
  messagePreviewLine,
  resolveWorkEntryToolPresentation,
  toolGroupAction,
  workEntryCommandDescription,
  workEntryDisplayIndicatesToolFailure,
  workEntryFileLabel,
  workEntryViewedImageDimensions,
  type ViewedImage,
  type WorkLogPresentationEntry,
  type WorkLogToolLifecycleStatus,
} from "./presentation.ts";
import { extractToolActivityPresentation } from "./toolPresentation.ts";

export type ThreadActivityStepKind =
  | "tool"
  | "reasoning"
  | "command"
  | "edit"
  | "read"
  | "search"
  | "subagent"
  | "error"
  | "compaction"
  | "todo";

/** The glyph of each kind of step in the mobile apps, by its `@novnski/icons` symbol name. */
export const ACTIVITY_STEP_SYMBOLS = {
  tool: "wrench",
  reasoning: "psychology",
  command: "terminal",
  edit: "square.and.pencil",
  read: "doc.text",
  search: "magnifyingglass",
  subagent: "robot",
  error: "exclamationmark.circle",
  compaction: "arrow.down.right.and.arrow.up.left",
  todo: "list.bullet",
  group: "square.stack.3d.up",
} as const satisfies Record<ThreadActivityStepKind | "group", string>;

export interface ThreadActivityStep {
  readonly id: string;
  readonly itemId: TurnItemId;
  readonly sourceThreadId: ThreadId;
  readonly runId: RunId | null;
  readonly createdAt: string;
  readonly kind: ThreadActivityStepKind;
  readonly label: string;
  readonly detail: string | null;
  readonly status: WorkLogToolLifecycleStatus;
  readonly failed: boolean;
  readonly viewedImagePath?: string | undefined;
  readonly viewedImageDimensions?: AssetImageDimensions | undefined;
  readonly changedFiles?: ReadonlyArray<string> | undefined;
  readonly childThreadId?: ThreadId | undefined;
  readonly projectedItem: OrchestrationV2ProjectedTurnItem;
}

export interface ThreadActivityMessage {
  readonly kind: "message";
  readonly id: string;
  readonly user: boolean;
  readonly text: string;
  readonly streaming: boolean;
}

type ActivityEntry = ThreadActivityMessage | ThreadActivityStep;
export type ThreadActivityRow =
  | ActivityEntry
  | {
      readonly kind: "group";
      readonly id: string;
      readonly label: string;
      readonly steps: readonly ThreadActivityStep[];
    };

const MESSAGE_PREVIEW_LENGTH = 200;

/** A message as one plain line, cut before it is cleaned because a message can be very long. */
export function activityMessagePreview(markdown: string): string {
  const text = messagePreviewLine(markdown.slice(0, 2_000)) || markdown.slice(0, 2_000).trim();
  return text.length > MESSAGE_PREVIEW_LENGTH
    ? `${graphemePrefix(text, MESSAGE_PREVIEW_LENGTH - 1)}…`
    : text;
}

function lastAgentMessagePreview(entries: readonly ActivityEntry[]): string | null {
  const message = entries.findLast((entry) => entry.kind === "message" && !entry.user);
  return message?.kind === "message" ? activityMessagePreview(message.text) : null;
}

export function activityFailedCount(count: number, resolve: M) {
  return resolve(msg`${{ count }} failed`);
}

export function activityStepCount(count: number, resolve: M) {
  return resolve(
    msg`${plural({ count }, { one: part`${{ count }} step`, other: part`${{ count }} steps` })}`,
  );
}

export function activityStepPresentation(
  step: ThreadActivityStep,
  active: boolean,
  expanded: boolean,
  streams: boolean,
) {
  const running = active && step.status === "inProgress";
  const item = step.projectedItem.item;
  const streamingThought = running && item.type === "reasoning" && item.streaming;
  const showOutput = expanded || (running && step.kind === "command");
  const streamOutput = showOutput && step.kind === "command" && streams;
  return {
    running,
    streamingThought,
    streamOutput,
    detail:
      !streamingThought && (expanded || running) && step.detail !== step.label ? step.detail : null,
    output: showOutput && !streamOutput ? turnItemOutputText(item) : null,
  };
}

// Keep the latest commands in view, and never bury failures, previews or ongoing work in a fold.
function activityRows(entries: readonly ActivityEntry[], resolve: M): ThreadActivityRow[] {
  const rows: ThreadActivityRow[] = [];
  let batch: ThreadActivityStep[] = [];
  function flush() {
    if (batch.length > 5) {
      const steps = batch.slice(0, -2);
      const first = steps[0]!;
      const kind = first.kind;
      const label =
        (kind === "command" || kind === "read" || kind === "edit" || kind === "search") &&
        steps.every((step) => step.kind === kind)
          ? callCountLabel(kind, steps.length, resolve)
          : activityStepCount(steps.length, resolve);
      rows.push({ kind: "group", id: "group:" + first.id, steps, label });
      rows.push(...batch.slice(-2));
    } else {
      rows.push(...batch);
    }
    batch = [];
  }
  for (const entry of entries) {
    if (
      entry.kind !== "message" &&
      entry.kind !== "todo" &&
      entry.kind !== "subagent" &&
      entry.kind !== "error" &&
      !entry.failed &&
      !entry.viewedImagePath &&
      entry.status === "completed"
    ) {
      batch.push(entry);
    } else {
      flush();
      rows.push(entry);
    }
  }
  flush();
  return rows;
}

export interface ThreadActivityViewedImage extends ViewedImage {
  readonly id: string;
  readonly itemId: TurnItemId;
  readonly runId: RunId | null;
  readonly turnKey: string;
  readonly createdAt: string;
  readonly label: string;
}

/** An image the user sent, and the message it came with. */
export type ThreadActivityUpload = ChatAttachment & {
  readonly itemId: TurnItemId;
  readonly createdAt: string;
};

export type ThreadActivitySharedVisual = {
  readonly id: string;
  readonly title: string;
  readonly runId: RunId | null;
  readonly turnKey: string;
  readonly createdAt: string;
} & (
  | {
      readonly kind: "html-render";
      readonly render: NonNullable<ReturnType<typeof htmlRenderFromToolItem>>;
    }
  | {
      readonly kind: "mcp-app";
      readonly app: NonNullable<ReturnType<typeof mcpAppFromToolItem>>;
      readonly sourceThreadId: ThreadId;
      readonly itemId: TurnItemId;
      readonly revision: string;
    }
);

export interface ThreadActivityTurn {
  readonly key: string;
  readonly runId: RunId | null;
  /** What the user asked, or what the agent concluded when it started the turn by itself. */
  readonly title: string | null;
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly durationMs: number | null;
  readonly active: boolean;
  readonly stepCount: number;
  readonly failedCount: number;
  readonly viewedImageCount: number;
  readonly rows: ReadonlyArray<ThreadActivityRow>;
  readonly viewedImages: ReadonlyArray<ThreadActivityViewedImage>;
  readonly sharedVisuals: ReadonlyArray<ThreadActivitySharedVisual>;
}

export interface ThreadActivitySummary {
  /** Newest first, like the rest of the library. */
  readonly uploads: ReadonlyArray<ThreadActivityUpload>;
  readonly turns: ReadonlyArray<ThreadActivityTurn>;
  readonly turnByRunId: ReadonlyMap<RunId, ThreadActivityTurn>;
  /** One per file: opening it again shows the same bytes, so only the latest time counts. */
  readonly viewedImages: ReadonlyArray<ThreadActivityViewedImage>;
  readonly sharedVisuals: ReadonlyArray<ThreadActivitySharedVisual>;
  readonly activeTurn: ThreadActivityTurn | null;
}

export type ChatPresencePhase =
  | "starting"
  | "thinking"
  | "writing"
  | "tool"
  | "waiting-subagents"
  | "waiting-user"
  | "compacting"
  | "worktree-setup";

/** A question or approval holds the run for the user, so the status names that wait, not a tool. */
export function chatRequestPresence(itemType: string | undefined, resolve: M) {
  if (itemType !== "user_input_request" && itemType !== "approval_request") return null;
  return {
    phase: "waiting-user",
    label:
      itemType === "user_input_request"
        ? resolve(msg("Waiting for your answer"))
        : resolve(msg("Approval needed")),
  } as const;
}

function itemLifecycleStatus(item: OrchestrationV2TurnItem): WorkLogToolLifecycleStatus {
  switch (item.status) {
    case "pending":
    case "running":
    case "waiting":
      return "inProgress";
    case "failed":
      return "failed";
    case "cancelled":
    case "interrupted":
      return "stopped";
    case "idle":
    case "completed":
      return "completed";
  }
}

function itemCreatedIso(row: OrchestrationV2ProjectedTurnItem): string {
  return DateTime.formatIso(row.item.startedAt ?? row.item.updatedAt);
}

function itemEndIso(item: OrchestrationV2TurnItem): string {
  return DateTime.formatIso(item.completedAt ?? item.updatedAt);
}

function shortenPath(filePath: string, workspaceRoot: string | undefined): string {
  const normalized = filePath.replaceAll("\\", "/");
  if (workspaceRoot) {
    const root = workspaceRoot.replaceAll("\\", "/").replace(/\/+$/, "");
    if (normalized.startsWith(`${root}/`)) {
      return normalized.slice(root.length + 1);
    }
  }
  const parts = normalized.split("/").filter(Boolean);
  return parts.length <= 2 ? normalized : parts.slice(-2).join("/");
}

function stepFromProjectedItem(
  row: OrchestrationV2ProjectedTurnItem,
  workspaceRoot: string | undefined,
  windowsHost: boolean,
  resolve: M,
): ThreadActivityStep | null {
  const { item } = row;
  const createdAt = itemCreatedIso(row);
  const status = itemLifecycleStatus(item);

  switch (item.type) {
    case "reasoning": {
      const thought = liveThoughtLine(item.text);
      if (!thought && !item.textOmitted && status !== "inProgress") return null;
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "reasoning",
        label:
          thought || (status === "inProgress" ? resolve(msg("Thinking")) : resolve(msg("Thought"))),
        detail: item.text.trim() || null,
        status,
        failed: false,
        projectedItem: row,
      };
    }
    case "command_execution": {
      const presentation = extractToolActivityPresentation(item);
      const entry: WorkLogPresentationEntry = {
        id: item.id,
        createdAt,
        tone: "tool",
        label: item.title ?? resolve(msg("Command")),
        itemType: "command_execution",
        command: item.input,
        toolLifecycleStatus: status,
        structuredPayload: item,
        ...presentation,
      };
      const description = workEntryCommandDescription(entry, resolve);
      const program =
        !description && status === "inProgress" && item.input
          ? commandProgramName(item.input, windowsHost)
          : null;
      const label =
        description ??
        (program ? resolve(msg`Running ${{ program }}`) : null) ??
        (item.input.trim() ? commandDisplayText(item.input) : null) ??
        resolve(msg("Command"));
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "command",
        label,
        detail: item.input.trim() || null,
        status,
        failed: status === "failed",
        projectedItem: row,
      };
    }
    case "file_change": {
      const rawFiles =
        item.changes && item.changes.length > 0
          ? item.changes.map((change) => change.path)
          : [item.fileName];
      const files = rawFiles.map((file) => shortenPath(file, workspaceRoot));
      const entry: WorkLogPresentationEntry = {
        id: item.id,
        createdAt,
        tone: "tool",
        label: item.title ?? resolve(msg("Edited file")),
        itemType: "file_change",
        changedFiles: rawFiles,
        toolLifecycleStatus: status,
        structuredPayload: item,
      };
      const first = files[0];
      const label =
        (first ? workEntryFileLabel(entry, resolve, first) : undefined) ??
        (first
          ? `${first}${files.length > 1 ? ` +${files.length - 1}` : ""}`
          : resolve(msg("File change")));
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "edit",
        label,
        detail: files.length > 0 ? files.join(", ") : null,
        status,
        failed: status === "failed",
        changedFiles: rawFiles,
        projectedItem: row,
      };
    }
    case "file_search": {
      const query = item.pattern?.trim() || null;
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "search",
        label: item.title?.trim() || query || resolve(msg("Search")),
        detail: query,
        status,
        failed: status === "failed",
        projectedItem: row,
      };
    }
    case "web_search": {
      const query = item.patterns?.join(", ").trim() || null;
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "search",
        label: item.title?.trim() || query || resolve(msg("Web search")),
        detail: query,
        status,
        failed: status === "failed",
        projectedItem: row,
      };
    }
    case "dynamic_tool": {
      const presentation = extractToolActivityPresentation(item);
      const fallbackName = item.toolName ?? resolve(msg("Tool"));
      const entry: WorkLogPresentationEntry = {
        id: item.id,
        createdAt,
        tone: "tool",
        label: item.title ?? fallbackName,
        itemType: "dynamic_tool",
        ...(item.title ? { toolTitle: item.title } : {}),
        toolLifecycleStatus: status,
        structuredPayload: item,
        ...presentation,
      };
      const action = toolGroupAction(entry);
      const paths = collectToolFilePaths({ input: item.input });
      const firstPath = paths[0] ? shortenPath(paths[0], workspaceRoot) : null;
      const title =
        resolveWorkEntryToolPresentation(entry, undefined, resolve)?.displayName ??
        dynamicToolTitle(item.toolName, item.input, item.title, resolve) ??
        (action === "read" && firstPath
          ? `${resolve(msg("Read"))} ${firstPath}`
          : item.title?.trim() || fallbackName);
      const kind: ThreadActivityStepKind =
        action === "read"
          ? "read"
          : action === "edit"
            ? "edit"
            : action === "search" ||
                action === "file-search" ||
                action === "code-search" ||
                action === "unspecified-search"
              ? "search"
              : "tool";
      const viewedImagePath = presentation.viewedImagePath;
      const viewedImageDimensions = workEntryViewedImageDimensions(entry);
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind,
        label: title,
        detail: firstPath,
        status,
        failed: workEntryDisplayIndicatesToolFailure(entry),
        ...(viewedImagePath ? { viewedImagePath } : {}),
        ...(viewedImageDimensions ? { viewedImageDimensions } : {}),
        ...(paths.length > 0 ? { changedFiles: paths } : {}),
        projectedItem: row,
      };
    }
    case "subagent": {
      const label = item.title?.trim() || resolve(msg("Subagent"));
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "subagent",
        label,
        detail: item.prompt.trim().slice(0, 140) || null,
        status,
        failed: status === "failed",
        ...(item.childThreadId ? { childThreadId: item.childThreadId } : {}),
        projectedItem: row,
      };
    }
    case "todo_list": {
      const done = item.steps.filter((step) => step.status === "completed").length;
      const total = item.steps.length;
      const current = item.steps.find((step) => step.status === "running")?.text;
      const label = current
        ? `${resolve(msg("Tasks"))} ${done}/${total} · ${current}`
        : `${resolve(msg("Tasks"))} ${done}/${total}`;
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "todo",
        label,
        detail: null,
        status,
        failed: false,
        projectedItem: row,
      };
    }
    case "compaction": {
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "compaction",
        label: item.summary?.trim() || resolve(msg("Context compacted")),
        detail: null,
        status,
        failed: status === "failed",
        projectedItem: row,
      };
    }
    case "error": {
      return {
        id: item.id,
        itemId: row.sourceItemId,
        sourceThreadId: row.sourceThreadId,
        runId: item.runId,
        createdAt,
        kind: "error",
        label: item.failure.message.trim() || resolve(msg("Error")),
        detail: null,
        status,
        failed: status === "failed",
        projectedItem: row,
      };
    }
    default:
      return null;
  }
}

export function deriveThreadActivity(
  visibleTurnItems: ReadonlyArray<OrchestrationV2ProjectedTurnItem>,
  options: {
    readonly activeRunId?: RunId | null | undefined;
    readonly isWorking?: boolean | undefined;
    readonly workspaceRoot?: string | undefined;
    readonly windowsHost?: boolean | undefined;
    readonly resolve?: M | undefined;
  } = {},
): ThreadActivitySummary {
  const resolve = options.resolve ?? mSource;
  const windowsHost = options.windowsHost ?? false;
  const activeRunId = options.activeRunId ?? null;
  const isWorking = options.isWorking === true;

  interface MutableTurn {
    key: string;
    runId: RunId | null;
    title: string | null;
    startedAt: string;
    lastEndedAt: string;
    entries: ActivityEntry[];
    stepCount: number;
    failedCount: number;
    viewedImagesByPath: Map<string, ThreadActivityViewedImage>;
    sharedVisuals: ThreadActivitySharedVisual[];
  }

  const uploads = new Map<string, ThreadActivityUpload>();
  const turnsList: MutableTurn[] = [];
  const turnByKey = new Map<string, MutableTurn>();
  let pendingPrompt: { text: string; createdAt: string } | null = null;
  let fallbackIndex = 0;
  let currentKey: string | null = null;
  let pendingMessages: ThreadActivityMessage[] = [];

  const ensureTurn = (runId: RunId | null, createdAt: string): MutableTurn => {
    const key = runId !== null ? `run:${runId}` : (currentKey ?? `turn:${++fallbackIndex}`);
    let turn = turnByKey.get(key);
    if (!turn) {
      turn = {
        key,
        runId,
        title: pendingPrompt?.text ?? null,
        startedAt: pendingPrompt?.createdAt ?? createdAt,
        lastEndedAt: createdAt,
        entries: pendingMessages,
        stepCount: 0,
        failedCount: 0,
        viewedImagesByPath: new Map(),
        sharedVisuals: [],
      };
      pendingPrompt = null;
      pendingMessages = [];
      turnsList.push(turn);
      turnByKey.set(key, turn);
    }
    currentKey = key;
    return turn;
  };

  for (const row of visibleTurnItems) {
    const { item } = row;
    if (turnItemIsWorkspacePreparation(item) && !item.deferredWork) continue;
    const createdAt = itemCreatedIso(row);

    if (item.type === "user_message") {
      for (const attachment of item.attachments)
        if (attachment.type === "image" && attachment.mimeType.startsWith("image/"))
          uploads.set(attachment.id, { ...attachment, itemId: item.id, createdAt });
    }
    if (item.type === "user_message" && !isSteerIntent(item.inputIntent)) {
      pendingMessages = [];
      pendingPrompt = { text: activityMessagePreview(item.text), createdAt };
      currentKey = item.runId !== null ? `run:${item.runId}` : `turn:${++fallbackIndex}`;
      if (isWorking && item.runId !== null && item.runId === activeRunId) {
        ensureTurn(item.runId, createdAt);
      }
      continue;
    }

    if (item.type === "assistant_message" || item.type === "user_message") {
      const streaming = item.type === "assistant_message" && item.streaming;
      if (!item.text.trim() && !streaming) continue;
      const key: string | null = item.runId !== null ? `run:${item.runId}` : currentKey;
      const turn = key ? turnByKey.get(key) : undefined;
      const message: ThreadActivityMessage = {
        kind: "message",
        id: item.id,
        // Replies can open with blank lines, which the bubbles here would keep.
        text: item.text.trim(),
        user: item.type === "user_message",
        streaming,
      };
      if (turn) {
        turn.entries.push(message);
        const endIso = itemEndIso(item);
        if (endIso > turn.lastEndedAt) turn.lastEndedAt = endIso;
      } else if (key === currentKey || (pendingPrompt && currentKey?.startsWith("turn:"))) {
        pendingMessages.push(message);
      }
      continue;
    }

    if (item.type === "dynamic_tool" && item.status === "completed") {
      const sentMessage = sentMessageFromToolItem(item);
      if (sentMessage !== undefined) {
        const turn = ensureTurn(item.runId, createdAt);
        const endIso = itemEndIso(item);
        if (endIso > turn.lastEndedAt) turn.lastEndedAt = endIso;
        turn.entries.push({
          kind: "message",
          id: item.id,
          text: sentMessage,
          user: false,
          streaming: false,
        });
        continue;
      }
      const html = htmlRenderFromToolItem(item);
      if (html !== undefined) {
        const turn = ensureTurn(item.runId, createdAt);
        const endIso = itemEndIso(item);
        if (endIso > turn.lastEndedAt) turn.lastEndedAt = endIso;
        turn.sharedVisuals.push({
          id: item.id,
          kind: "html-render",
          render: html,
          title: html.title?.trim() || resolve(msg("Visual render")),
          runId: item.runId,
          turnKey: turn.key,
          createdAt,
        });
        continue;
      }
      const mcpApp = mcpAppFromToolItem(item);
      if (mcpApp !== undefined) {
        const turn = ensureTurn(item.runId, createdAt);
        turn.sharedVisuals.push({
          id: item.id,
          kind: "mcp-app",
          app: mcpApp,
          sourceThreadId: row.sourceThreadId,
          itemId: row.sourceItemId,
          revision: turnItemDetailRevision(item),
          title: item.title?.trim() || item.toolName || resolve(msg("App")),
          runId: item.runId,
          turnKey: turn.key,
          createdAt,
        });
      }
    }

    const step = stepFromProjectedItem(row, options.workspaceRoot, windowsHost, resolve);
    if (step === null) continue;

    const turn = ensureTurn(item.runId, createdAt);
    const endIso = itemEndIso(item);
    if (endIso > turn.lastEndedAt) turn.lastEndedAt = endIso;
    turn.entries.push(step);
    turn.stepCount++;
    if (step.failed) turn.failedCount++;

    if (step.viewedImagePath && !step.failed) {
      const pending = step.status === "inProgress";
      const earlier = turn.viewedImagesByPath.get(step.viewedImagePath);
      const dimensions = step.viewedImageDimensions ?? earlier?.dimensions;
      turn.viewedImagesByPath.set(step.viewedImagePath, {
        id: `${turn.key}:${step.viewedImagePath}`,
        path: step.viewedImagePath,
        itemId: item.id,
        pending: (earlier?.pending ?? true) && pending,
        ...(dimensions ? { dimensions } : {}),
        runId: step.runId,
        turnKey: turn.key,
        createdAt,
        label: shortenPath(step.viewedImagePath, options.workspaceRoot),
      });
    }
  }

  const turns: ThreadActivityTurn[] = [];
  const turnByRunId = new Map<RunId, ThreadActivityTurn>();
  const viewedImagesByPath = new Map<string, ThreadActivityViewedImage>();
  const allSharedVisuals: ThreadActivitySharedVisual[] = [];
  let activeTurn: ThreadActivityTurn | null = null;

  for (const mutable of turnsList) {
    const viewedImages = [...mutable.viewedImagesByPath.values()];
    const active =
      isWorking &&
      (activeRunId !== null
        ? mutable.runId === activeRunId
        : mutable === turnsList.at(-1) &&
          mutable.entries.some((entry) =>
            entry.kind === "message" ? entry.streaming : entry.status === "inProgress",
          ));
    const startMs = Date.parse(mutable.startedAt);
    const endMs = Date.parse(mutable.lastEndedAt);
    const durationMs =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? endMs - startMs
        : null;
    const turn: ThreadActivityTurn = {
      key: mutable.key,
      runId: mutable.runId,
      title: mutable.title || (active ? null : lastAgentMessagePreview(mutable.entries)),
      startedAt: mutable.startedAt,
      completedAt: active ? null : mutable.lastEndedAt,
      durationMs,
      active,
      stepCount: mutable.stepCount,
      failedCount: mutable.failedCount,
      viewedImageCount: viewedImages.length,
      rows: activityRows(mutable.entries, resolve),
      viewedImages,
      sharedVisuals: mutable.sharedVisuals,
    };
    turns.push(turn);
    if (turn.runId !== null) turnByRunId.set(turn.runId, turn);
    if (active) activeTurn = turn;
    for (const image of viewedImages) {
      viewedImagesByPath.delete(image.path);
      viewedImagesByPath.set(image.path, image);
    }
    allSharedVisuals.push(...mutable.sharedVisuals);
  }

  return {
    turns,
    turnByRunId,
    uploads: [...uploads.values()].reverse(),
    viewedImages: [...viewedImagesByPath.values()].reverse(),
    sharedVisuals: allSharedVisuals.reverse(),
    activeTurn,
  };
}

type ThreadPreviewShell = Pick<
  OrchestrationV2ThreadShell,
  "latestVisibleMessage" | "status" | "activeRunId" | "pendingRuntimeRequest" | "lastError"
>;

/**
 * Clean 1-line subtitle preview for sidebar/home thread rows derived from
 * the bounded reply excerpt and active run state.
 */
export function resolveThreadPreviewText(
  input: ThreadPreviewShell | { readonly source: ThreadPreviewShell },
  resolve: M = mSource,
  showStatusText = true,
): string | null {
  const shell = "source" in input ? input.source : input;
  if (showStatusText && shell.pendingRuntimeRequest !== null) {
    return shell.pendingRuntimeRequest.kind === "user_input"
      ? resolve(msg("Waiting for your answer"))
      : resolve(msg("Approval needed"));
  }
  const raw = shell.latestVisibleMessage?.text;
  if (raw) {
    const cleaned = messagePreviewLine(raw);
    if (cleaned.length > 0) {
      return cleaned.length > 96 ? `${graphemePrefix(cleaned, 95)}…` : cleaned;
    }
  }
  if (shell.activeRunId !== null || shell.status === "running" || shell.status === "starting") {
    return showStatusText ? resolve(msg("Working…")) : null;
  }
  if (shell.lastError?.trim()) {
    const err = shell.lastError.replace(/\s+/gu, " ").trim();
    return err.length > 96 ? `${graphemePrefix(err, 95)}…` : err;
  }
  return null;
}
