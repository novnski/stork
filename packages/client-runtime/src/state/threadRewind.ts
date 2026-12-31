import type { CommandId, MessageId, RunAttemptId, RunId } from "@novnski/contracts/baseSchemas";
import type { OrchestrationMessageContext } from "@novnski/contracts/composerContext";
import {
  findProviderHandoffAtRewindBoundary,
  type OrchestrationV2ProviderTurn,
  type OrchestrationV2ThreadProjection,
} from "@novnski/contracts/orchestrationV2";
import {
  collectComposerContextReferences,
  replaceComposerContextReferences,
  stripAttachmentOnlyBootstrapPrompt,
} from "@novnski/shared/composerContextReferences";
import { msg } from "gt-i18n";

import { translatableError } from "../errors/translatable.ts";
import type { ThreadOutline, ThreadStructure } from "./models.ts";
import { findRevertCheckpoint } from "./threadCheckpoints.ts";
import type { ThreadHistoryGapSeam } from "./threadHistoryMerge.ts";

export function hasThreadStartCheckpoint(
  projection: ThreadStructure | null,
  hasMoreHistory: boolean,
) {
  if (!projection || !findRevertCheckpoint(projection, 0)) return false;
  // The current fork's marker separates the paged parent prefix from all local runs.
  return (
    !hasMoreHistory ||
    projection.visibleTurnItems.some(
      (row) =>
        row.visibility === "synthetic" &&
        row.item.type === "fork" &&
        row.item.targetThreadId === projection.thread.id,
    )
  );
}

/** A visible predecessor pins a rewind through its provider turn or the first destination handoff. */
export function deriveAvailableRevertTurnCounts(projection: ThreadOutline | null) {
  const available = new Map<RunId | null, number>();
  const providerThread = projection?.providerThreads.find(
    (candidate) => candidate.id === projection.thread.activeProviderThreadId,
  );
  if (
    !providerThread?.providerSessionId ||
    providerThread.providerInstanceId !== projection?.thread.modelSelection.instanceId
  )
    return available;
  available.set(null, 0);
  const captured = new Set(
    projection.checkpoints.flatMap((checkpoint) =>
      checkpoint.runId !== null &&
      checkpoint.appRunOrdinal !== null &&
      checkpoint.status !== "stale"
        ? [checkpoint.runId]
        : [],
    ),
  );
  const attemptsById = new Map(projection.attempts.map((attempt) => [attempt.id, attempt]));
  const providerTurnsById = new Map<
    OrchestrationV2ProviderTurn["id"],
    OrchestrationV2ProviderTurn
  >();
  const latestTurnByAttempt = new Map<RunAttemptId, OrchestrationV2ProviderTurn>();
  for (const turn of projection.providerTurns) {
    providerTurnsById.set(turn.id, turn);
    if (turn.runAttemptId === null) continue;
    const latest = latestTurnByAttempt.get(turn.runAttemptId);
    if (latest === undefined || turn.ordinal > latest.ordinal) {
      latestTurnByAttempt.set(turn.runAttemptId, turn);
    }
  }
  for (const run of projection.runs) {
    if (
      providerThread.firstRunOrdinal === run.ordinal + 1 &&
      findProviderHandoffAtRewindBoundary(providerThread, run, projection.contextHandoffs)?.delivery
        ?.status === "inline" &&
      findRevertCheckpoint(projection, run.ordinal)?.conversationOnly
    ) {
      available.set(run.id, run.ordinal);
    }
    if (run.activeAttemptId === null || !captured.has(run.id)) continue;
    const attempt = attemptsById.get(run.activeAttemptId);
    const providerTurn =
      latestTurnByAttempt.get(run.activeAttemptId) ??
      (attempt?.providerTurnId == null ? undefined : providerTurnsById.get(attempt.providerTurnId));
    // A ready file checkpoint alone cannot restore the provider conversation.
    if (providerTurn?.providerThreadId === providerThread.id) available.set(run.id, run.ordinal);
  }
  return available;
}

/** What a rewind target needs from one row of the timeline, oldest first. */
export interface RewindTimelineEntry {
  readonly runId: RunId | null;
  readonly ordinal: number | undefined;
  /** Inherited history belongs to the source thread, not our checkpoint scope. */
  readonly inherited: boolean;
  /** Set on the prompt that started its run. */
  readonly promptId: MessageId | null;
}

/**
 * The turn each prompt can be rewound to. Run ordinals keep increasing after a rewind; only
 * visible local runs define predecessors.
 */
export function revertTurnCountsByPrompt(input: {
  readonly entries: Iterable<RewindTimelineEntry>;
  readonly turnCountByRunId: ReadonlyMap<RunId | null, number>;
  readonly threadStartAvailable: boolean;
  readonly historyGaps?: ReadonlyArray<ThreadHistoryGapSeam> | undefined;
  readonly unsettledRunId?: RunId | null;
}): Map<MessageId, number> {
  const targetByRunId = new Map<RunId, number | undefined>();
  const byPrompt = new Map<MessageId, number>();
  const historyGaps = input.historyGaps ?? [];
  let nextGap = 0;
  let previousRunId: RunId | null = null;
  for (const { runId, ordinal, inherited, promptId } of input.entries) {
    if (inherited) continue;
    if (
      ordinal !== undefined &&
      nextGap < historyGaps.length &&
      ordinal >= historyGaps[nextGap]!.ordinal
    ) {
      while (nextGap < historyGaps.length && ordinal >= historyGaps[nextGap]!.ordinal) nextGap += 1;
      previousRunId = null;
      targetByRunId.clear();
    }
    if (runId === null) continue;
    if (!targetByRunId.has(runId)) {
      targetByRunId.set(
        runId,
        previousRunId === null
          ? nextGap === 0 && input.threadStartAvailable
            ? 0
            : undefined
          : input.turnCountByRunId.get(previousRunId),
      );
      previousRunId = runId;
    }
    if (promptId === null || runId === input.unsettledRunId) continue;
    const target = targetByRunId.get(runId);
    if (target !== undefined) byPrompt.set(promptId, target);
  }
  return byPrompt;
}

export interface LatestTurnUndo {
  readonly runId: RunId;
  readonly messageId: MessageId;
  readonly turnCount: number;
}

const isFinished = (run: OrchestrationV2ThreadProjection["runs"][number]) =>
  run.status === "completed" || run.status === "interrupted" || run.status === "failed";

/** The prompt of the thread's latest turn, and the turn to go back to for undoing it. */
export function latestTurnUndo(
  structure: ThreadStructure | null,
  history: {
    readonly hasMoreHistory: boolean;
    readonly gaps?: ReadonlyArray<ThreadHistoryGapSeam> | undefined;
  },
): LatestTurnUndo | null {
  if (structure === null) return null;
  const available = deriveAvailableRevertTurnCounts(structure);
  if (available.size === 0) return null;
  let latest: RewindTimelineEntry | undefined;
  const entries = structure.visibleTurnItems.flatMap(({ item, visibility }) => {
    if (
      item.type !== "user_message" &&
      item.type !== "assistant_message" &&
      item.type !== "notification"
    )
      return [];
    const entry: RewindTimelineEntry = {
      runId: item.runId,
      ordinal: item.ordinal,
      inherited: visibility === "inherited",
      promptId:
        item.type === "user_message" &&
        (item.inputIntent === "turn_start" || item.inputIntent === "queued_turn")
          ? item.messageId
          : null,
    };
    if (entry.promptId !== null && !entry.inherited) latest = entry;
    return [entry];
  });
  const messageId = latest?.promptId;
  const runId = latest?.runId;
  if (messageId == null || runId == null) return null;
  const turnCount = revertTurnCountsByPrompt({
    entries,
    turnCountByRunId: available,
    threadStartAvailable:
      available.has(null) && hasThreadStartCheckpoint(structure, history.hasMoreHistory),
    historyGaps: history.gaps,
  }).get(messageId);
  if (turnCount === undefined) return null;
  const latestOrdinal = structure.runs.find((run) => run.id === runId)?.ordinal;
  // A finished turn in between would be taken back unseen.
  const skipsTurn = structure.runs.some(
    (run) =>
      run.ordinal > turnCount &&
      (latestOrdinal === undefined || run.ordinal < latestOrdinal) &&
      run.id !== runId &&
      isFinished(run),
  );
  return skipsTurn ? null : { runId, messageId, turnCount };
}

/** `latestTurnUndo` as a string, so a selector over the thread changes only with its answer. */
export function latestTurnUndoKey(...input: Parameters<typeof latestTurnUndo>): string | null {
  const undo = latestTurnUndo(...input);
  return undo === null ? null : JSON.stringify(undo);
}

export const latestTurnUndoFromKey = (key: string) => JSON.parse(key) as LatestTurnUndo;

/**
 * Rewinds a thread and waits until its projection shows it. Resolves with the names of the
 * repositories that had nothing to restore.
 */
export function waitForThreadRewind(input: {
  readonly readProjection: () => OrchestrationV2ThreadProjection | null;
  readonly subscribe: (onChange: () => void) => () => void;
  readonly turnCount: number;
  readonly requestId: CommandId;
  readonly revert: () => Promise<void>;
  readonly timeoutMs?: number | undefined;
}): Promise<ReadonlyArray<string>> {
  const { readProjection, turnCount, requestId, timeoutMs = 120_000 } = input;
  const initial = readProjection();
  const providerThreadId = initial?.thread.activeProviderThreadId;
  const initialProviderThread = initial?.providerThreads.find(
    (providerThread) => providerThread.id === providerThreadId,
  );
  const initialProviderThreadIds = new Set(initial?.providerThreads.map((thread) => thread.id));
  // Paging can omit the source run. Rollback commits the entire settled suffix atomically.
  const witness = initial?.runs.reduce<(typeof initial.runs)[number] | undefined>((latest, run) => {
    if (run.ordinal <= turnCount || (!isFinished(run) && run.status !== "cancelled")) return latest;
    return latest === undefined || run.ordinal > latest.ordinal ? run : latest;
  }, undefined);
  if (witness === undefined) {
    return Promise.reject(
      translatableError(msg("The thread has changed. Select a message to rewind again.")),
    );
  }
  return new Promise<ReadonlyArray<string>>((resolve, reject) => {
    let settled = false;
    let accepted = false;
    let unsubscribe = () => {};
    let timeout: ReturnType<typeof globalThis.setTimeout> | undefined;
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      if (timeout !== undefined) globalThis.clearTimeout(timeout);
      unsubscribe();
      if (error !== undefined) return reject(error);
      const unrestored = readProjection()?.thread.rollbackUnrestored;
      resolve(unrestored?.requestId === requestId ? unrestored.repositories : []);
    };
    const inspect = () => {
      const thread = readProjection();
      if (!thread) return;
      const failure = thread.thread.rollbackFailure;
      if (failure?.requestId === requestId) {
        finish(new Error(failure.message));
        return;
      }
      if (
        accepted &&
        thread.providerThreads.some(
          (providerThread) =>
            (providerThread.id === providerThreadId ||
              // Claude resets to a fresh root session when rewinding to thread start.
              ((turnCount === 0 || initialProviderThread?.firstRunOrdinal === turnCount + 1) &&
                providerThread.ownerNodeId === null &&
                providerThread.appThreadId === initial?.thread.id &&
                providerThread.providerInstanceId === initialProviderThread?.providerInstanceId &&
                !initialProviderThreadIds.has(providerThread.id))) &&
            providerThread.lastRunOrdinal === (turnCount === 0 ? null : turnCount),
        ) &&
        thread.runs.some((run) => run.id === witness.id && run.status === "rolled_back")
      )
        finish();
    };
    unsubscribe = input.subscribe(inspect);
    // oxlint-disable-next-line effecttsgo/global-timers -- The apps call this outside an Effect runtime.
    timeout = globalThis.setTimeout(() => {
      finish(translatableError(msg("Timed out waiting for the thread to rewind.")));
    }, timeoutMs);
    Promise.resolve()
      .then(input.revert)
      .then(() => {
        accepted = true;
        inspect();
      }, finish);
  });
}

/**
 * What goes back into the composer when a prompt is taken back on a phone: its text and the
 * records its chips point to. Files stay behind, since a phone cannot turn a sent file into a
 * draft one, so their chips go too.
 */
export function promptForUndoneTurn(message: {
  readonly text: string;
  readonly context?: OrchestrationMessageContext | undefined;
}): { readonly text: string; readonly context: OrchestrationMessageContext | undefined } {
  const files = new Set(
    message.context?.records.flatMap((record) =>
      "attachmentId" in record ? [record.contextId] : [],
    ),
  );
  const text = replaceComposerContextReferences(
    stripAttachmentOnlyBootstrapPrompt(message.text),
    (reference) => (files.has(reference.contextId) ? "" : reference.source),
  ).trim();
  const referenced = new Set<string>(
    collectComposerContextReferences(text).map((reference) => reference.contextId),
  );
  const records = message.context?.records.filter((record) => referenced.has(record.contextId));
  return {
    text,
    context:
      message.context !== undefined && records !== undefined && records.length > 0
        ? { ...message.context, records }
        : undefined,
  };
}

/** Takes back a thread's latest turn, and resolves with what goes back into the composer. */
export async function undoThreadTurn(input: {
  readonly readProjection: () => OrchestrationV2ThreadProjection | null;
  readonly subscribe: (onChange: () => void) => () => void;
  readonly undo: LatestTurnUndo;
  readonly restoreFiles: boolean;
  readonly requestId: CommandId;
  readonly revert: (command: {
    readonly commandId: CommandId;
    readonly turnCount: number;
    readonly restoreFiles: boolean;
    readonly checkpointId?: string;
    readonly scopeId?: string;
  }) => Promise<void>;
}): Promise<{
  readonly prompt: ReturnType<typeof promptForUndoneTurn>;
  readonly unrestored: ReadonlyArray<string>;
}> {
  const { undo, requestId, restoreFiles } = input;
  const projection = input.readProjection();
  const message = projection?.messages.find((candidate) => candidate.id === undo.messageId);
  const undone = projection?.runs.find((run) => run.id === undo.runId);
  if (
    message === undefined ||
    undone === undefined ||
    // Going back would also take back a turn that finished after the user was asked.
    projection?.runs.some((run) => run.ordinal > undone.ordinal && isFinished(run))
  ) {
    throw translatableError(msg("The thread has changed. Select a message to rewind again."));
  }
  // Read before the rewind takes the message out of the thread.
  const prompt = promptForUndoneTurn(message);
  const checkpoint = findRevertCheckpoint(projection, undo.turnCount);
  const unrestored = await waitForThreadRewind({
    readProjection: input.readProjection,
    subscribe: input.subscribe,
    turnCount: undo.turnCount,
    requestId,
    revert: () =>
      input.revert({
        commandId: requestId,
        turnCount: undo.turnCount,
        restoreFiles,
        ...(checkpoint === undefined
          ? {}
          : { checkpointId: checkpoint.id, scopeId: checkpoint.scopeId }),
      }),
  });
  return { prompt, unrestored };
}
