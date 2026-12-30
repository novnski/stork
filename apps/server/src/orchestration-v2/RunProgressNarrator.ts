import {
  CommandId,
  MessageId,
  type RunId,
  type ThreadId,
  type TurnItemId,
} from "@novnski/contracts/baseSchemas";
import {
  isCompactionCommandMessage,
  isOrchestrationV2WorkActive,
  type OrchestrationV2DomainEvent,
  type OrchestrationV2TurnItem,
} from "@novnski/contracts/orchestrationV2";
import * as IdAllocator from "@novnski/provider-core/server/IdAllocator";
import { graphemePrefix } from "@novnski/shared/graphemes";
import { routineSpan } from "@novnski/shared/observability";
import { resolveProjectSettings } from "@novnski/shared/projectSettings";
import * as Cause from "effect/Cause";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";

import * as Scheduler from "../scheduling/Scheduler.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import * as EventSink from "./EventSink.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectStore from "./ProjectStore.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ThreadViewers from "./ThreadViewers.ts";

const INITIAL_SILENCE_MS = 2 * 60_000;
const FOLLOWUP_SILENCE_MS = 150_000;
const RETRY_COOLDOWN_MS = 90_000;
const FAILURE_BACKOFF_MS = 5 * 60_000;
const MIN_WORK_ITEMS_SINCE_BUBBLE = 4;
const MAX_UPDATES_PER_RUN = 12;
const MAX_FAILURES_PER_RUN = 2;
const MAX_TRACKED_WORK_IDS = 64;
const MAX_CONCURRENT_NARRATIONS = 2;
const PROGRESS_UPDATE_TIMEOUT = "30 seconds" as const;
const MAX_RECENT_ACTIVITY_CHARS = 5_500;
const MAX_REASONING_SNIPPET_CHARS = 360;
const MAX_RECENT_REASONING_ITEMS = 6;

interface TrackedRun {
  readonly threadId: ThreadId;
  readonly runId: RunId;
  startedAtMs: number;
  lastBubbleAtMs: number;
  lastWasNarrated: boolean;
  narratedCount: number;
  readonly seenWorkIds: Set<TurnItemId>;
  workRevision: number;
  skippedRevision: number | null;
  readonly streamingAssistantIds: Set<TurnItemId>;
  readonly pendingRequestIds: Set<string>;
  inFlight: boolean;
  lastAttemptAtMs: number;
  failureCount: number;
}

const isNarratableWorkItem = (item: OrchestrationV2TurnItem): boolean => {
  switch (item.type) {
    case "reasoning":
      return item.text.trim().length > 0;
    case "command_execution":
      return item.title !== "Workspace ready" && item.input.trim() !== "Preparing workspace";
    case "file_change":
    case "file_search":
    case "web_search":
    case "dynamic_tool":
    case "todo_list":
    case "subagent":
      return true;
    default:
      return false;
  }
};

function compactOneLine(value: string, maxChars: number): string {
  const collapsed = value.replace(/\s+/gu, " ").trim();
  if (collapsed.length <= maxChars) return collapsed;
  return `${graphemePrefix(collapsed, maxChars - 1).trimEnd()}…`;
}

function shortenPath(filePath: string, workspaceRoot: string | undefined): string {
  const normalized = filePath.replaceAll("\\", "/");
  if (workspaceRoot) {
    const root = workspaceRoot.replaceAll("\\", "/").replace(/\/+$/u, "");
    if (normalized.startsWith(`${root}/`)) {
      return normalized.slice(root.length + 1);
    }
  }
  const parts = normalized.split("/").filter(Boolean);
  return parts.length <= 2 ? normalized : parts.slice(-2).join("/");
}

function formatTodoList(item: Extract<OrchestrationV2TurnItem, { type: "todo_list" }>): string {
  return item.steps.map((step) => `[${step.status}] ${step.text}`).join("\n");
}

function buildRunActivityDigest(input: {
  readonly runItems: ReadonlyArray<OrchestrationV2TurnItem>;
  readonly lastAssistantOrdinal: number;
  readonly workspaceRoot: string | undefined;
}): {
  readonly workItemCount: number;
  readonly todoSummary: string | undefined;
  readonly recentActivity: string;
} {
  const latestTodo = input.runItems.findLast(
    (item): item is Extract<OrchestrationV2TurnItem, { type: "todo_list" }> =>
      item.type === "todo_list" && item.steps.length > 0,
  );
  const tail = input.runItems.filter((item) => item.ordinal > input.lastAssistantOrdinal);
  const workItems = tail.filter(isNarratableWorkItem);

  const reasoningIndices = new Set<number>();
  let reasoningKept = 0;
  for (let i = tail.length - 1; i >= 0 && reasoningKept < MAX_RECENT_REASONING_ITEMS; i -= 1) {
    const item = tail[i]!;
    if (item.type === "reasoning" && item.text.trim().length > 0) {
      reasoningIndices.add(i);
      reasoningKept += 1;
    }
  }

  const lines: Array<string> = [];
  let pendingReads = 0;
  const pendingReadNames: Array<string> = [];
  const flushReads = () => {
    if (pendingReads === 0) return;
    const sample = pendingReadNames.slice(0, 4).join(", ");
    const extra = pendingReads > 4 ? ` (+${pendingReads - 4} more)` : "";
    lines.push(
      sample.length > 0
        ? `- Inspected/searched ${pendingReads} item(s): ${sample}${extra}`
        : `- Inspected/searched ${pendingReads} item(s)`,
    );
    pendingReads = 0;
    pendingReadNames.length = 0;
  };

  for (let i = 0; i < tail.length; i += 1) {
    const item = tail[i]!;
    switch (item.type) {
      case "reasoning": {
        if (!reasoningIndices.has(i)) continue;
        flushReads();
        lines.push(`- Thought: ${compactOneLine(item.text, MAX_REASONING_SNIPPET_CHARS)}`);
        break;
      }
      case "file_change": {
        flushReads();
        const rawPaths =
          item.changes && item.changes.length > 0
            ? item.changes.map((change) => change.path)
            : [item.fileName];
        const paths = rawPaths.map((file) => shortenPath(file, input.workspaceRoot)).join(", ");
        lines.push(`- Edited (${item.status}): ${compactOneLine(paths, 200)}`);
        break;
      }
      case "command_execution": {
        if (!isNarratableWorkItem(item)) continue;
        flushReads();
        // The summary model may be a different provider. Shell arguments can contain credentials.
        const exit = item.exitCode == null ? "" : `, exit ${item.exitCode}`;
        lines.push(`- Command (${item.status}${exit})`);
        break;
      }
      case "subagent": {
        flushReads();
        const label = item.title?.trim() || "Subagent";
        lines.push(`- Subagent (${item.status}): ${compactOneLine(label, 140)}`);
        break;
      }
      case "error": {
        flushReads();
        lines.push(`- Error (${item.status})`);
        break;
      }
      case "dynamic_tool":
      case "file_search":
      case "web_search": {
        pendingReads += 1;
        const label =
          item.type === "dynamic_tool"
            ? item.title?.trim() || item.toolName || "tool"
            : item.type === "file_search"
              ? item.pattern?.trim() || "file search"
              : item.patterns?.join(", ").trim() || "web search";
        const compact = compactOneLine(label, 60);
        if (pendingReadNames.length < 4 && !pendingReadNames.includes(compact)) {
          pendingReadNames.push(compact);
        }
        break;
      }
      default:
        break;
    }
  }
  flushReads();

  // Keep the newest entries within the character cap so recent findings and edits always survive.
  const kept: Array<string> = [];
  let totalChars = 0;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]!;
    if (kept.length > 0 && totalChars + line.length + 1 > MAX_RECENT_ACTIVITY_CHARS) {
      kept.unshift("- [Earlier activity omitted]");
      break;
    }
    kept.unshift(line);
    totalChars += line.length + 1;
  }

  return {
    workItemCount: workItems.length,
    todoSummary: latestTodo ? formatTodoList(latestTodo) : undefined,
    recentActivity: kept.join("\n"),
  };
}

const isSilenceDue = (entry: TrackedRun, nowMs: number): boolean => {
  if (
    entry.inFlight ||
    entry.skippedRevision === entry.workRevision ||
    entry.streamingAssistantIds.size > 0 ||
    entry.pendingRequestIds.size > 0 ||
    entry.narratedCount >= MAX_UPDATES_PER_RUN ||
    entry.failureCount >= MAX_FAILURES_PER_RUN ||
    entry.seenWorkIds.size < MIN_WORK_ITEMS_SINCE_BUBBLE
  ) {
    return false;
  }
  const silenceNeeded = entry.lastWasNarrated ? FOLLOWUP_SILENCE_MS : INITIAL_SILENCE_MS;
  if (nowMs - entry.lastBubbleAtMs < silenceNeeded) {
    return false;
  }
  if (entry.lastAttemptAtMs > 0) {
    const cooldown = entry.failureCount > 0 ? FAILURE_BACKOFF_MS : RETRY_COOLDOWN_MS;
    if (nowMs - entry.lastAttemptAtMs < cooldown) {
      return false;
    }
  }
  return true;
};

const makeNarrator = Effect.gen(function* () {
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const projects = yield* ProjectStore.ProjectStoreV2;
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const eventSink = yield* EventSink.EventSinkV2;
  const ids = yield* IdAllocator.IdAllocatorV2;
  const serverSettings = yield* ServerSettings.ServerSettingsService;
  const textGeneration = yield* TextGeneration.TextGeneration;
  const threadViewers = yield* ThreadViewers.ThreadViewers;
  const fileSystem = yield* FileSystem.FileSystem;
  const scope = yield* Effect.scope;
  const concurrency = yield* Semaphore.make(MAX_CONCURRENT_NARRATIONS);
  const tracked = new Map<RunId, TrackedRun>();
  const terminalRunIds = new Set<RunId>();
  let bootstrapped = false;

  const markTerminalRun = (runId: RunId) => {
    tracked.delete(runId);
    terminalRunIds.add(runId);
    if (terminalRunIds.size > 512) {
      const oldest = terminalRunIds.values().next().value;
      if (oldest !== undefined) terminalRunIds.delete(oldest);
    }
  };

  const ensureTracked = (threadId: ThreadId, runId: RunId, startedAtMs: number): TrackedRun => {
    const existing = tracked.get(runId);
    if (existing !== undefined) {
      existing.startedAtMs = Math.min(existing.startedAtMs, startedAtMs);
      return existing;
    }
    const created: TrackedRun = {
      threadId,
      runId,
      startedAtMs,
      lastBubbleAtMs: startedAtMs,
      lastWasNarrated: false,
      narratedCount: 0,
      seenWorkIds: new Set(),
      workRevision: 0,
      skippedRevision: null,
      streamingAssistantIds: new Set(),
      pendingRequestIds: new Set(),
      inFlight: false,
      lastAttemptAtMs: 0,
      failureCount: 0,
    };
    tracked.set(runId, created);
    return created;
  };

  const observeEvent = (event: OrchestrationV2DomainEvent) => {
    switch (event.type) {
      case "run.created":
      case "run.updated": {
        const run = event.payload;
        if (run.status === "running") {
          terminalRunIds.delete(run.id);
          ensureTracked(
            run.threadId,
            run.id,
            DateTime.toEpochMillis(run.startedAt ?? event.occurredAt),
          );
        } else {
          markTerminalRun(run.id);
        }
        return;
      }
      case "runtime-request.updated": {
        const req = event.payload;
        for (const entry of tracked.values()) {
          if (entry.threadId !== event.threadId) continue;
          if (req.status === "pending") entry.pendingRequestIds.add(req.id);
          else entry.pendingRequestIds.delete(req.id);
        }
        return;
      }
      case "turn-item.updated": {
        const item = event.payload;
        if (item.runId === null || terminalRunIds.has(item.runId)) return;
        let entry = tracked.get(item.runId);
        if (entry === undefined) {
          if (!isNarratableWorkItem(item)) return;
          entry = ensureTracked(
            item.threadId,
            item.runId,
            DateTime.toEpochMillis(item.startedAt ?? item.updatedAt),
          );
        }
        if (item.type === "assistant_message") {
          if (item.streaming) entry.streamingAssistantIds.add(item.id);
          else entry.streamingAssistantIds.delete(item.id);
          if (item.streaming || item.text.trim().length > 0) {
            const updatedAtMs = DateTime.toEpochMillis(item.updatedAt);
            if (updatedAtMs > entry.lastBubbleAtMs) {
              entry.lastBubbleAtMs = updatedAtMs;
            }
            entry.seenWorkIds.clear();
            entry.lastWasNarrated = item.progressUpdate === true;
          }
          return;
        }
        if (
          item.type === "approval_request" ||
          item.type === "user_input_request" ||
          item.type === "secret_request" ||
          item.type === "link_request" ||
          item.type === "feedback_request" ||
          item.type === "handoff_request"
        ) {
          if (isOrchestrationV2WorkActive(item.status)) entry.pendingRequestIds.add(item.id);
          else entry.pendingRequestIds.delete(item.id);
          return;
        }
        if (isNarratableWorkItem(item)) {
          entry.workRevision++;
          if (entry.seenWorkIds.size < MAX_TRACKED_WORK_IDS) entry.seenWorkIds.add(item.id);
        }
        return;
      }
      default:
        return;
    }
  };

  const bootstrapActiveRuns = Effect.fn("RunProgressNarrator.bootstrapActiveRuns")(function* () {
    const candidates = yield* projections
      .listActiveThreads(undefined, true)
      .pipe(Effect.orElseSucceed(() => []));
    for (const candidate of candidates) {
      const records = yield* projections
        .getThreadRecords(candidate.id, ["runs", "turnItems", "runtimeRequests"])
        .pipe(Effect.orElseSucceed(() => null));
      if (records === null) continue;
      for (const run of records.runs) {
        if (run.status !== "running" || terminalRunIds.has(run.id)) continue;
        const entry = ensureTracked(
          run.threadId,
          run.id,
          DateTime.toEpochMillis(run.startedAt ?? run.requestedAt),
        );
        for (const req of records.runtimeRequests) {
          if (req.status === "pending") {
            entry.pendingRequestIds.add(req.id);
          }
        }
        const runItems = records.turnItems
          .filter((item) => item.runId === run.id)
          .toSorted((left, right) => left.ordinal - right.ordinal);
        for (const item of runItems) {
          if (item.type === "assistant_message") {
            if (item.streaming) entry.streamingAssistantIds.add(item.id);
            if (item.streaming || item.text.trim().length > 0) {
              entry.lastBubbleAtMs = Math.max(
                entry.lastBubbleAtMs,
                DateTime.toEpochMillis(item.updatedAt),
              );
              entry.seenWorkIds.clear();
              entry.lastWasNarrated = item.progressUpdate === true;
              if (item.progressUpdate === true) entry.narratedCount += 1;
            }
          } else if (isNarratableWorkItem(item) && entry.seenWorkIds.size < MAX_TRACKED_WORK_IDS) {
            entry.seenWorkIds.add(item.id);
          }
        }
      }
    }
  });

  yield* forkParked(
    Stream.runForEach(orchestrator.streamReactorEvents("withTurnItems"), (event) =>
      Effect.sync(() => observeEvent(event)),
    ),
  );

  const narrateRun = Effect.fn("RunProgressNarrator.narrateRun")(function* (entry: TrackedRun) {
    const workRevision = entry.workRevision;
    const records = yield* projections.getThreadRecords(
      entry.threadId,
      ["runs", "messages", "turnItems", "runtimeRequests"],
      {
        runIds: [entry.runId],
        messageRunIds: [entry.runId],
        turnItemRunIds: [entry.runId],
      },
    );
    const run = records.runs.find((candidate) => candidate.id === entry.runId);
    if (run === undefined || run.status !== "running") {
      markTerminalRun(entry.runId);
      return;
    }
    if (records.thread.lineage.parentThreadId !== null && !threadViewers.isViewed(entry.threadId)) {
      return;
    }
    if (records.runtimeRequests.some((request) => request.status === "pending")) {
      return;
    }

    const triggerMessage = records.messages.find((message) => message.id === run.userMessageId);
    if (triggerMessage !== undefined && isCompactionCommandMessage(triggerMessage)) {
      return;
    }

    const runItems = records.turnItems
      .filter((item) => item.runId === entry.runId)
      .toSorted((left, right) => left.ordinal - right.ordinal);
    const triggerTurnItem = runItems.find(
      (item): item is Extract<OrchestrationV2TurnItem, { type: "user_message" }> =>
        item.type === "user_message" && item.messageId === run.userMessageId,
    );
    const userPrompt = triggerMessage?.text ?? triggerTurnItem?.text ?? "";

    const assistantMessages = runItems.filter(
      (item): item is Extract<OrchestrationV2TurnItem, { type: "assistant_message" }> =>
        item.type === "assistant_message",
    );
    if (assistantMessages.some((item) => item.streaming)) {
      return;
    }
    const nonEmptyAssistants = assistantMessages.filter((item) => item.text.trim().length > 0);
    const existingNarratedCount = nonEmptyAssistants.filter(
      (item) => item.progressUpdate === true,
    ).length;
    entry.narratedCount = Math.max(entry.narratedCount, existingNarratedCount);
    if (entry.narratedCount >= MAX_UPDATES_PER_RUN) {
      return;
    }

    const lastAssistant = nonEmptyAssistants.at(-1);
    const nowBefore = DateTime.toEpochMillis(yield* DateTime.now);
    const startedAtMs = DateTime.toEpochMillis(run.startedAt ?? run.requestedAt);
    const lastBubbleMs = lastAssistant
      ? DateTime.toEpochMillis(lastAssistant.updatedAt)
      : startedAtMs;
    const silenceNeeded =
      lastAssistant?.progressUpdate === true ? FOLLOWUP_SILENCE_MS : INITIAL_SILENCE_MS;
    if (nowBefore - lastBubbleMs < silenceNeeded) {
      entry.lastBubbleAtMs = Math.max(entry.lastBubbleAtMs, lastBubbleMs);
      return;
    }

    const project = yield* projects.get(records.thread.projectId);
    if (Option.isNone(project)) {
      return;
    }
    const workspaceRoot = project.value.workspaceRoot;
    const snapshotLastAssistantOrdinal = lastAssistant?.ordinal ?? -1;
    const digest = buildRunActivityDigest({
      runItems,
      lastAssistantOrdinal: snapshotLastAssistantOrdinal,
      workspaceRoot,
    });
    if (
      digest.workItemCount < MIN_WORK_ITEMS_SINCE_BUBBLE ||
      digest.recentActivity.trim().length === 0
    ) {
      return;
    }

    const worktreePath = records.thread.worktreePath;
    const worktreeExists =
      worktreePath !== null &&
      (yield* fileSystem.exists(worktreePath).pipe(Effect.orElseSucceed(() => false)));
    const settings = resolveProjectSettings(
      yield* serverSettings.getSettings,
      records.thread.projectId,
    ).settings;

    const generated = yield* textGeneration
      .generateRunProgressUpdate({
        cwd: worktreeExists ? worktreePath : workspaceRoot,
        userPrompt,
        previousUpdates: nonEmptyAssistants.map((item) => item.text),
        todoSummary: digest.todoSummary,
        recentActivity: digest.recentActivity,
        elapsedMinutes: Math.max(1, (nowBefore - startedAtMs) / 60_000),
        modelSelection: settings.textGenerationModelSelection,
        projectId: records.thread.projectId,
        responseTimeout: PROGRESS_UPDATE_TIMEOUT,
      })
      .pipe(
        Effect.catchCause((cause) => {
          if (Cause.hasInterruptsOnly(cause)) return Effect.interrupt;
          entry.failureCount += 1;
          const failure = Cause.squash(cause);
          return Effect.logWarning("orchestration-v2.run-progress-narrator.generation-failed", {
            threadId: entry.threadId,
            runId: entry.runId,
            failureCount: entry.failureCount,
            errorTag: Predicate.hasProperty(failure, "_tag") ? String(failure._tag) : "unknown",
          }).pipe(Effect.as(null));
        }),
      );

    if (generated === null) return;
    const messageText = generated.message.trim();
    if (messageText.length === 0) {
      entry.skippedRevision = workRevision;
      return;
    }

    const sequence = existingNarratedCount + 1;
    const now = yield* DateTime.now;
    const commandId = CommandId.make(`command:progress-update:${entry.runId}:${sequence}`);
    const messageId = MessageId.make(`message:progress-update:${entry.runId}:${sequence}`);
    const turnItemId = ids.derive.runSignalTurnItem({
      runId: entry.runId,
      signal: `progress-update:${sequence}`,
    });

    const onlyIf = projections
      .getThreadRecords(entry.threadId, ["runs", "turnItems", "runtimeRequests"], {
        runIds: [entry.runId],
        turnItemRunIds: [entry.runId],
        turnItemTypes: ["assistant_message"],
      })
      .pipe(
        Effect.map((current) => {
          const currentRun = current.runs.find((candidate) => candidate.id === entry.runId);
          if (currentRun === undefined || currentRun.status !== "running") return false;
          if (current.runtimeRequests.some((request) => request.status === "pending")) {
            return false;
          }
          return !current.turnItems.some(
            (item) =>
              item.runId === entry.runId &&
              item.type === "assistant_message" &&
              (item.streaming ||
                (item.text.trim().length > 0 && item.ordinal > snapshotLastAssistantOrdinal)),
          );
        }),
        Effect.orElseSucceed(() => false),
      );

    const committed = yield* eventSink.write({
      onlyIf,
      events: [
        {
          id: yield* ids.allocate.event({ threadId: entry.threadId, commandId }),
          type: "message.updated",
          threadId: entry.threadId,
          runId: entry.runId,
          ...(run.rootNodeId === null ? {} : { nodeId: run.rootNodeId }),
          providerInstanceId: run.providerInstanceId,
          occurredAt: now,
          payload: {
            id: messageId,
            threadId: entry.threadId,
            runId: entry.runId,
            nodeId: run.rootNodeId,
            role: "assistant",
            createdBy: "agent",
            creationSource: "server",
            progressUpdate: true,
            text: messageText,
            attachments: [],
            streaming: false,
            createdAt: now,
            updatedAt: now,
          },
        },
        {
          id: yield* ids.allocate.event({ threadId: entry.threadId, commandId }),
          type: "turn-item.updated",
          threadId: entry.threadId,
          runId: entry.runId,
          ...(run.rootNodeId === null ? {} : { nodeId: run.rootNodeId }),
          providerInstanceId: run.providerInstanceId,
          occurredAt: now,
          payload: {
            id: turnItemId,
            threadId: entry.threadId,
            runId: entry.runId,
            nodeId: run.rootNodeId,
            providerThreadId: run.providerThreadId,
            providerTurnId: null,
            nativeItemRef: null,
            parentItemId: null,
            // EventSink allocates the real position after the run's existing items.
            ordinal: 0,
            status: "completed",
            title: null,
            startedAt: now,
            completedAt: now,
            updatedAt: now,
            type: "assistant_message",
            phase: "commentary",
            delivery: "async",
            progressUpdate: true,
            messageId,
            text: messageText,
            streaming: false,
          },
        },
      ],
    });

    if (committed.length > 0) {
      entry.narratedCount = sequence;
      entry.lastBubbleAtMs = DateTime.toEpochMillis(now);
      entry.lastWasNarrated = true;
      entry.seenWorkIds.clear();
      entry.failureCount = 0;
    }
  });

  return Effect.fn("RunProgressNarrator.sweep", { attributes: routineSpan })(function* () {
    if (!bootstrapped) {
      bootstrapped = true;
      yield* bootstrapActiveRuns();
    }
    if (tracked.size === 0) return;
    const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
    for (const entry of tracked.values()) {
      if (!isSilenceDue(entry, nowMs)) continue;
      entry.inFlight = true;
      entry.lastAttemptAtMs = nowMs;
      yield* concurrency
        .withPermits(1)(narrateRun(entry))
        .pipe(
          Effect.catchCause((cause) =>
            Cause.hasInterruptsOnly(cause)
              ? Effect.void
              : Effect.logWarning("orchestration-v2.run-progress-narrator.sweep-failed", {
                  threadId: entry.threadId,
                  runId: entry.runId,
                  errorTag: Predicate.hasProperty(Cause.squash(cause), "_tag")
                    ? String((Cause.squash(cause) as { readonly _tag: unknown })._tag)
                    : "unknown",
                }),
          ),
          Effect.ensuring(
            Effect.sync(() => {
              entry.inFlight = false;
            }),
          ),
          Effect.forkIn(scope),
        );
    }
  });
});

export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const sweep = yield* makeNarrator;
    const scheduler = yield* Scheduler.Scheduler;
    yield* scheduler.register("run-progress-narrator", sweep());
  }),
);
