import type { MessageId, RunId } from "@novnski/contracts/baseSchemas";

import type { ThreadCheckpointSummary } from "../state/threadCheckpoints.ts";
import { repositoryFilePath, turnChanges, turnHasChanges } from "../state/threadRepositories.ts";

export interface TurnReceipt {
  readonly summary: ThreadCheckpointSummary;
  readonly durationMs: number | null;
  /** Nothing the user said follows it. */
  readonly latest: boolean;
  /** Set on the thread's last turn: undoing an earlier one would drop what came after it. */
  readonly undo: { readonly turnCount: number; readonly messageId: MessageId } | null;
}

interface ReceiptMessage {
  readonly id: MessageId;
  readonly role: string;
  readonly runId?: RunId | null | undefined;
  readonly streaming: boolean;
  /** On a prompt: the turn to go back to for undoing what followed it. */
  readonly revertTurnCount?: number | undefined;
}

/** What each finished turn changed, keyed by the last message of the turn. */
export function turnReceipts(input: {
  readonly messages: ReadonlyArray<ReceiptMessage>;
  readonly summaries: ReadonlyArray<ThreadCheckpointSummary>;
  /** The turn still running, whose changes are not final. */
  readonly unsettledRunId: RunId | null;
  readonly durationOf: (runId: RunId) => number | null;
}): ReadonlyMap<MessageId, TurnReceipt> {
  const receipts = new Map<MessageId, TurnReceipt>();
  const changesByRun = new Map(
    input.summaries.flatMap((summary) =>
      summary.runId !== input.unsettledRunId && turnHasChanges(summary)
        ? [[summary.runId, summary]]
        : [],
    ),
  );
  if (changesByRun.size === 0) return receipts;
  const { messages } = input;
  let latestTurn = true;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.role === "user") {
      latestTurn = false;
      continue;
    }
    const summary = message.runId ? changesByRun.get(message.runId) : undefined;
    if (summary === undefined || message.streaming) continue;
    changesByRun.delete(summary.runId);
    const prompt = latestTurn
      ? messages.findLast(
          (candidate) =>
            candidate.role === "user" &&
            candidate.runId === summary.runId &&
            candidate.revertTurnCount !== undefined,
        )
      : undefined;
    receipts.set(message.id, {
      summary,
      durationMs: input.durationOf(summary.runId),
      latest: latestTurn,
      undo:
        prompt?.revertTurnCount === undefined
          ? null
          : { turnCount: prompt.revertTurnCount, messageId: prompt.id },
    });
  }
  return receipts;
}

export const turnReceiptsEqual = (a: TurnReceipt | undefined, b: TurnReceipt | undefined) =>
  a?.summary === b?.summary &&
  a?.durationMs === b?.durationMs &&
  a?.latest === b?.latest &&
  a?.undo?.turnCount === b?.undo?.turnCount;

const LISTED_FILES = 8;

/** The files a receipt lists, and how many it leaves to the full changes. */
export function receiptFiles(summary: ThreadCheckpointSummary) {
  const { rootFiles, repositories, totals } = turnChanges(summary);
  const files = [
    ...rootFiles,
    ...repositories.flatMap(({ relativePath, files }) =>
      files.map((file) => ({
        ...file,
        path: relativePath ? repositoryFilePath(relativePath, file.path) : file.path,
      })),
    ),
  ].slice(0, LISTED_FILES);
  return { files, more: totals.count - files.length, totals };
}
