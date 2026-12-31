import {
  CheckpointId,
  CheckpointScopeId,
  CommandId,
  MessageId,
  RunId,
} from "@novnski/contracts/baseSchemas";
import type { OrchestrationV2ThreadProjection } from "@novnski/contracts/orchestrationV2";
import { describe, expect, it } from "vite-plus/test";

import {
  type ComposerContextReference,
  formatInlineContextReference,
} from "../composerEditor/inlineContextReferences.ts";
import { latestTurnUndo, promptForUndoneTurn, undoThreadTurn } from "./threadRewind.ts";

const FULL_HISTORY = { hasMoreHistory: false };

/** A thread whose turns each hold a prompt and an answer. */
function thread(turns: ReadonlyArray<number>, visible = turns) {
  const run = (ordinal: number) => RunId.make(`run-${ordinal}`);
  return {
    thread: {
      id: "thread",
      activeProviderThreadId: "provider-thread",
      modelSelection: { instanceId: "codex" },
    },
    providerThreads: [
      {
        id: "provider-thread",
        appThreadId: "thread",
        ownerNodeId: null,
        providerInstanceId: "codex",
        providerSessionId: "session",
        firstRunOrdinal: 1,
        lastRunOrdinal: turns.at(-1),
      },
    ],
    contextHandoffs: [],
    checkpointScopes: [],
    checkpoints: [
      { id: "start", scopeId: "root", runId: null, appRunOrdinal: null, ordinalWithinScope: 0 },
      ...turns.map((ordinal) => ({
        id: `checkpoint-${ordinal}`,
        scopeId: "root",
        runId: run(ordinal),
        appRunOrdinal: ordinal,
        ordinalWithinScope: ordinal,
      })),
    ].map((checkpoint) => ({ ...checkpoint, status: "ready" })),
    runs: turns.map((ordinal) => ({
      id: run(ordinal),
      ordinal,
      status: "completed",
      activeAttemptId: `attempt-${ordinal}`,
    })),
    attempts: turns.map((ordinal) => ({ id: `attempt-${ordinal}`, providerTurnId: null })),
    providerTurns: turns.map((ordinal) => ({
      id: `turn-${ordinal}`,
      runAttemptId: `attempt-${ordinal}`,
      ordinal: 1,
      providerThreadId: "provider-thread",
    })),
    messages: turns.map((ordinal) => ({
      id: MessageId.make(`prompt-${ordinal}`),
      runId: run(ordinal),
      role: "user",
      text: `Prompt ${ordinal}`,
      attachments: [],
    })),
    visibleTurnItems: visible.flatMap((ordinal) => [
      {
        visibility: "local",
        item: {
          type: "user_message",
          messageId: MessageId.make(`prompt-${ordinal}`),
          inputIntent: "turn_start",
          runId: run(ordinal),
          ordinal: ordinal * 10,
        },
      },
      {
        visibility: "local",
        item: { type: "assistant_message", runId: run(ordinal), ordinal: ordinal * 10 + 1 },
      },
    ]),
  } as unknown as OrchestrationV2ThreadProjection;
}

describe("latestTurnUndo", () => {
  it("goes back to the turn before the latest prompt", () => {
    expect(latestTurnUndo(thread([1, 2, 3]), FULL_HISTORY)).toEqual({
      runId: "run-3",
      messageId: "prompt-3",
      turnCount: 2,
    });
    expect(latestTurnUndo(thread([1]), FULL_HISTORY)?.turnCount).toBe(0);
  });

  it("offers nothing while turns before the latest one are not loaded", () => {
    const paged = { hasMoreHistory: true };
    expect(latestTurnUndo(thread([1, 2, 3], [3]), paged)).toBeNull();
    // Without its gap reported, the first turn would read as the one before the third.
    expect(latestTurnUndo(thread([1, 2, 3], [1, 3]), FULL_HISTORY)).toBeNull();
    const gaps = [{ seamItemId: "seam", ordinal: 30 }];
    expect(latestTurnUndo(thread([1, 3], [1, 3]), { ...FULL_HISTORY, gaps })).toBeNull();
  });
});

describe("promptForUndoneTurn", () => {
  it("keeps the text and its mentions, without the files a phone cannot send again", () => {
    const record = (kind: string, id: string, extra = {}) => ({ kind, contextId: id, ...extra });
    const chip = (label: string, kind: string, contextId: string) =>
      formatInlineContextReference({ kind, contextId, label } as ComposerContextReference);
    const text = `Look at ${chip("shot.png", "image", "ctx-image")} next to ${chip("Plan", "thread", "ctx-thread")}`;
    const context = {
      version: 1,
      records: [
        record("image", "ctx-image", { attachmentId: "attachment" }),
        record("thread", "ctx-thread"),
      ],
    } as never;
    const prompt = promptForUndoneTurn({ text, context });
    expect(prompt.text).toBe(`Look at  next to ${chip("Plan", "thread", "ctx-thread")}`);
    expect(prompt.context?.records.map((entry) => entry.contextId)).toEqual(["ctx-thread"]);
  });
});

describe("undoThreadTurn", () => {
  const undo = {
    runId: RunId.make("run-3"),
    messageId: MessageId.make("prompt-3"),
    turnCount: 2,
  };

  function harness(
    settle: (current: OrchestrationV2ThreadProjection) => unknown,
    turns = [1, 2, 3],
  ) {
    let projection = thread(turns);
    let notify = () => {};
    const sent: unknown[] = [];
    const result = undoThreadTurn({
      readProjection: () => projection,
      subscribe: (onChange) => {
        notify = onChange;
        return () => {};
      },
      undo,
      restoreFiles: false,
      requestId: CommandId.make("undo"),
      revert: async (command) => {
        sent.push(command);
        queueMicrotask(() => {
          projection = settle(projection) as typeof projection;
          notify();
        });
      },
    });
    return { result, sent };
  }

  it("returns the prompt once the thread shows the turn as taken back", async () => {
    const { result, sent } = harness((current) => ({
      ...current,
      messages: current.messages.slice(0, -1),
      runs: current.runs.map((run) =>
        run.ordinal === 3 ? { ...run, status: "rolled_back" } : run,
      ),
      providerThreads: current.providerThreads.map((entry) => ({ ...entry, lastRunOrdinal: 2 })),
    }));
    await expect(result).resolves.toEqual({
      prompt: { text: "Prompt 3", context: undefined },
      unrestored: [],
    });
    expect(sent).toEqual([
      {
        commandId: "undo",
        turnCount: 2,
        restoreFiles: false,
        checkpointId: CheckpointId.make("checkpoint-2"),
        scopeId: CheckpointScopeId.make("root"),
      },
    ]);
  });

  it("refuses once a newer turn has finished", async () => {
    const { result, sent } = harness((current) => current, [1, 2, 3, 4]);
    await expect(result).rejects.toThrow();
    expect(sent).toEqual([]);
  });

  it("rejects with the server's reason when the thread could not go back", async () => {
    const { result } = harness((current) => ({
      ...current,
      thread: { ...current.thread, rollbackFailure: { requestId: "undo", message: "No session" } },
    }));
    await expect(result).rejects.toThrow("No session");
  });
});
