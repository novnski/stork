import { assert, describe, it } from "@effect/vitest";
import {
  EventId,
  IsoDateTime,
  MessageId,
  ProjectId,
  RunId,
  ThreadId,
  TurnItemId,
} from "@novnski/contracts/baseSchemas";
import { TextGenerationError } from "@novnski/contracts/git";
import type { OrchestrationV2TurnItem } from "@novnski/contracts/orchestrationV2";
import { ProviderInstanceId } from "@novnski/contracts/providerInstance";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as IdAllocator from "@novnski/provider-core/server/IdAllocator";
import { historicalMessage } from "@novnski/provider-core/server/handoffBudget";
import { subagentResultForRun } from "@novnski/provider-core/server/subagentProjection";
import * as TextGenerationOperations from "@novnski/provider-core/server/textGenerationOperations";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Scope from "effect/Scope";
import * as TestClock from "effect/testing/TestClock";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import * as Scheduler from "../scheduling/Scheduler.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import * as EventSink from "./EventSink.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ProjectStore from "./ProjectStore.ts";
import * as ProviderAdapterRegistry from "./ProviderAdapterRegistry.ts";
import * as RunProgressNarrator from "./RunProgressNarrator.ts";
import * as ThreadViewers from "./ThreadViewers.ts";
import {
  makeRun,
  makeThread,
  makeTurnItem,
  messageUpdatedEvent,
  runEvent,
  threadCreatedEvent,
  turnItemUpdatedEvent,
} from "../../testkit/PersistenceFixtures.ts";
import * as ProviderReplayHarness from "../../testkit/ProviderReplayHarness.ts";

const makeTestTextGeneration = (
  handler: TextGeneration.TextGeneration["Service"]["generateRunProgressUpdate"],
) =>
  Layer.succeed(
    TextGeneration.TextGeneration,
    TextGeneration.TextGeneration.of({
      ...TextGenerationOperations.fromRunner("Test", (request) =>
        Effect.fail(
          new TextGenerationError({
            operation: request.operation,
            detail: `Unexpected operation ${request.operation}`,
          }),
        ),
      ),
      generateRunProgressUpdate: handler,
    }),
  );

const setupHarness = (
  handler: TextGeneration.TextGeneration["Service"]["generateRunProgressUpdate"],
) => {
  const databaseLayer = SqlitePersistence.layerMemory;
  const baseRuntime = ProviderReplayHarness.layerWithRegistry(
    { name: "run-progress-narrator" },
    ProviderAdapterRegistry.layerFromAdapters([]),
    { databaseLayer, runEffectWorker: false },
  );
  const projectStoreLayer = ProjectStore.layer.pipe(Layer.provide(databaseLayer));
  const idAllocatorLayer = IdAllocator.layer.pipe(Layer.provide(NodeCrypto.layerSecureRandom));
  const textGenLayer = makeTestTextGeneration(handler);
  const narratorDeps = Layer.mergeAll(
    baseRuntime,
    NodeServices.layer,
    projectStoreLayer,
    idAllocatorLayer,
    ThreadViewers.layer,
    Scheduler.layer,
    ServerSettings.layerTest(),
    textGenLayer,
  );
  return narratorDeps;
};

const seedProjectAndThread = (input: {
  readonly projectId: ProjectId;
  readonly threadId: ThreadId;
  readonly runId: RunId;
  readonly at: DateTime.Utc;
  readonly parentThreadId?: ThreadId | null;
}) =>
  Effect.gen(function* () {
    const projects = yield* ProjectStore.ProjectStoreV2;
    const eventSink = yield* EventSink.EventSinkV2;
    const userMessageId = MessageId.make(`message:${input.runId}:user`);
    const atIso = IsoDateTime.make(DateTime.formatIso(input.at));
    yield* projects.apply({
      sequence: 0,
      eventId: EventId.make(`event:${input.projectId}:created`),
      aggregateKind: "project",
      aggregateId: input.projectId,
      occurredAt: atIso,
      commandId: null,
      causationEventId: null,
      correlationId: null,
      metadata: {},
      type: "project.created",
      payload: {
        projectId: input.projectId,
        title: "Acvila",
        workspaceRoot: "/workspace/acvila",
        defaultModelSelection: null,
        scripts: [],
        createdAt: atIso,
        updatedAt: atIso,
      },
    });
    yield* eventSink.write({
      events: [
        threadCreatedEvent(
          `event:${input.threadId}:created`,
          makeThread(input.threadId, input.at, {
            projectId: input.projectId,
            lineage: {
              parentThreadId: input.parentThreadId ?? null,
              relationshipToParent: input.parentThreadId ? "subagent" : null,
              rootThreadId: input.parentThreadId ?? input.threadId,
            },
          }),
          input.at,
        ),
        messageUpdatedEvent(`event:${input.runId}:user-msg`, {
          id: userMessageId,
          threadId: input.threadId,
          runId: input.runId,
          nodeId: null,
          role: "user",
          createdBy: "user",
          creationSource: "web",
          text: "fix remote pairing 530 error",
          attachments: [],
          streaming: false,
          createdAt: input.at,
          updatedAt: input.at,
        }),
        runEvent(
          `event:${input.runId}:running`,
          "run.created",
          makeRun(input.threadId, input.runId, input.at, {
            status: "running",
            userMessageId,
            startedAt: input.at,
            providerInstanceId: ProviderInstanceId.make("antigravity"),
          }),
          input.at,
        ),
      ],
    });
  });

const emitWorkBurst = (input: {
  readonly threadId: ThreadId;
  readonly runId: RunId;
  readonly prefix: string;
  readonly at: DateTime.Utc;
  readonly reasoningText: string;
  readonly editedFile: string;
}) =>
  Effect.gen(function* () {
    const eventSink = yield* EventSink.EventSinkV2;
    yield* eventSink.write({
      events: [
        turnItemUpdatedEvent(
          `event:${input.prefix}:read`,
          makeTurnItem(input.threadId, TurnItemId.make(`item:${input.prefix}:read`), input.at, {
            type: "dynamic_tool",
            runId: input.runId,
            ordinal: 0,
            status: "completed",
            title: "Read PersonalAccess.ts",
            toolName: "Read",
            input: { path: "/workspace/acvila/apps/desktop/src/backend/PersonalAccess.ts" },
            output: "ok",
          }),
        ),
        turnItemUpdatedEvent(
          `event:${input.prefix}:cmd`,
          makeTurnItem(input.threadId, TurnItemId.make(`item:${input.prefix}:cmd`), input.at, {
            type: "command_execution",
            runId: input.runId,
            ordinal: 0,
            status: "completed",
            title: "Ran command",
            input: "API_TOKEN=private-example rg -n 530 apps/",
            output: "found",
            exitCode: 0,
          }),
        ),
        turnItemUpdatedEvent(
          `event:${input.prefix}:reasoning`,
          makeTurnItem(
            input.threadId,
            TurnItemId.make(`item:${input.prefix}:reasoning`),
            input.at,
            {
              type: "reasoning",
              runId: input.runId,
              ordinal: 0,
              status: "completed",
              text: input.reasoningText,
              streaming: false,
            },
          ),
        ),
        turnItemUpdatedEvent(
          `event:${input.prefix}:edit`,
          makeTurnItem(input.threadId, TurnItemId.make(`item:${input.prefix}:edit`), input.at, {
            type: "file_change",
            runId: input.runId,
            ordinal: 0,
            status: "completed",
            title: "Changed files",
            fileName: input.editedFile,
          }),
        ),
      ],
    });
  });

describe("RunProgressNarrator", () => {
  it.effect(
    "emits a persisted async commentary bubble after 2 minutes of silence, updates sidebar preview, and stays excluded from handoffs and subagent results",
    () =>
      Effect.gen(function* () {
        const startMs = Date.parse("2026-12-29T20:35:00.000Z");
        yield* TestClock.setTime(startMs);
        const calls = yield* Queue.unbounded<TextGeneration.RunProgressUpdateGenerationInput>();
        const narratorMessage =
          "Found the issue — the pairing QR shows up before `cloudflared` finishes starting. Updating desktop probing now.";

        const layer = setupHarness((input) =>
          Queue.offer(calls, input).pipe(Effect.as({ message: narratorMessage })),
        );

        yield* Effect.gen(function* () {
          const projections = yield* ProjectionStore.ProjectionStoreV2;
          const projectId = ProjectId.make("project:narrator:1");
          const threadId = ThreadId.make("thread:narrator:1");
          const runId = RunId.make("run:narrator:1");

          yield* Layer.build(RunProgressNarrator.layer);
          // Let the live event subscription attach before writing live run events.
          yield* TestClock.adjust("5 seconds");
          const runStartMs = startMs + 5_000;
          yield* seedProjectAndThread({
            projectId,
            threadId,
            runId,
            at: DateTime.makeUnsafe(runStartMs),
          });
          yield* emitWorkBurst({
            threadId,
            runId,
            prefix: "burst1",
            at: DateTime.makeUnsafe(runStartMs + 30_000),
            reasoningText:
              "Timestamps confirm the QR code renders 17 seconds before cloudflared registers.",
            editedFile: "/workspace/acvila/apps/desktop/src/backend/PersonalAccess.ts",
          });

          // Before 2 minutes of silence, nothing fires.
          yield* TestClock.adjust("90 seconds");
          assert.strictEqual(yield* Queue.size(calls), 0);

          // Crossing 2 minutes triggers narration on the next scheduler tick.
          yield* TestClock.adjust("35 seconds");
          const request = yield* Queue.take(calls);
          assert.include(request.userPrompt, "fix remote pairing 530 error");
          assert.include(request.recentActivity, "PersonalAccess.ts");
          assert.notInclude(request.recentActivity, "private-example");
          assert.include(request.recentActivity, "17 seconds before cloudflared registers");

          // Let the commit fiber finish writing to ProjectionStore.
          yield* TestClock.adjust("100 millis");

          const records = yield* projections.getThreadRecords(threadId, [
            "runs",
            "messages",
            "turnItems",
          ]);
          const narratedItem = records.turnItems.find(
            (item): item is Extract<OrchestrationV2TurnItem, { type: "assistant_message" }> =>
              item.type === "assistant_message" && item.progressUpdate === true,
          );
          assert.isDefined(narratedItem);
          assert.strictEqual(narratedItem.phase, "commentary");
          assert.strictEqual(narratedItem.delivery, "async");
          assert.strictEqual(narratedItem.text, narratorMessage);
          assert.strictEqual(narratedItem.streaming, false);

          // Sidebar preview reflects the narrated update while the run is active.
          const shell = yield* projections.getThreadShell(threadId);
          assert.strictEqual(shell?.latestVisibleMessage?.text, narratorMessage.slice(0, 96));

          // Context handoff and delegated subagent reporting exclude narrated updates.
          assert.isNull(historicalMessage(narratedItem));
          const run = records.runs.find((candidate) => candidate.id === runId)!;
          const result = subagentResultForRun(
            {
              turnItems: records.turnItems,
              messages: records.messages,
              runs: records.runs,
              providerTurns: [],
            },
            run,
          );
          assert.isNull(result.turnItemId);
          assert.notInclude(result.text, narratorMessage);

          // Once the run completes with a final answer, history paging still keeps the narrated bubble inline.
          const eventSink = yield* EventSink.EventSinkV2;
          const doneAt = DateTime.makeUnsafe(runStartMs + 180_000);
          yield* eventSink.write({
            events: [
              turnItemUpdatedEvent(
                "event:narrator:final",
                makeTurnItem(threadId, TurnItemId.make("item:narrator:final"), doneAt, {
                  type: "assistant_message",
                  runId,
                  ordinal: 0,
                  status: "completed",
                  messageId: MessageId.make("message:narrator:final"),
                  text: "Fixed the tunnel startup probe and deferred pairing QR display.",
                  streaming: false,
                }),
              ),
              runEvent(
                "event:narrator:done",
                "run.updated",
                makeRun(threadId, runId, doneAt, {
                  status: "completed",
                  startedAt: DateTime.makeUnsafe(runStartMs),
                  completedAt: doneAt,
                  providerInstanceId: ProviderInstanceId.make("antigravity"),
                }),
              ),
            ],
          });
          const reloaded = yield* projections.getThreadProjection(threadId);
          assert.isTrue(
            reloaded.visibleTurnItems.some(
              (row) =>
                row.item.type === "assistant_message" &&
                row.item.progressUpdate === true &&
                row.item.text === narratorMessage,
            ),
          );
        }).pipe(Effect.provide(layer));
      }),
  );

  it.effect("drops an in-flight narrated update if the model speaks before commit", () =>
    Effect.gen(function* () {
      const startMs = Date.parse("2026-12-29T20:35:00.000Z");
      yield* TestClock.setTime(startMs);
      const startAt = DateTime.makeUnsafe(startMs);
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();

      const layer = setupHarness(() =>
        Deferred.succeed(started, undefined).pipe(
          Effect.andThen(Deferred.await(release)),
          Effect.as({ message: "Stale narrated update that should be dropped." }),
        ),
      );

      yield* Effect.gen(function* () {
        const eventSink = yield* EventSink.EventSinkV2;
        const projections = yield* ProjectionStore.ProjectionStoreV2;
        const projectId = ProjectId.make("project:narrator:race");
        const threadId = ThreadId.make("thread:narrator:race");
        const runId = RunId.make("run:narrator:race");

        yield* seedProjectAndThread({ projectId, threadId, runId, at: startAt });
        yield* emitWorkBurst({
          threadId,
          runId,
          prefix: "race",
          at: DateTime.makeUnsafe(startMs + 20_000),
          reasoningText: "Investigating tunnel probe timeout.",
          editedFile: "/workspace/acvila/apps/desktop/src/backend/PersonalAccess.ts",
        });
        yield* Layer.build(RunProgressNarrator.layer);

        yield* TestClock.adjust("125 seconds");
        yield* Deferred.await(started);

        // While TextGeneration is in flight, the main agent posts its own reply.
        const realReplyAt = DateTime.makeUnsafe(startMs + 126_000);
        const realMessageId = MessageId.make("message:race:real");
        yield* eventSink.write({
          events: [
            turnItemUpdatedEvent(
              "event:race:real-reply",
              makeTurnItem(threadId, TurnItemId.make("item:race:real-reply"), realReplyAt, {
                type: "assistant_message",
                runId,
                ordinal: 0,
                status: "completed",
                messageId: realMessageId,
                text: "Implemented the fix and running final checks.",
                streaming: false,
              }),
            ),
          ],
        });

        // Release TextGeneration; atomic onlyIf must abort writing the stale update.
        yield* Deferred.succeed(release, undefined);
        yield* TestClock.adjust("100 millis");
        yield* Effect.yieldNow;

        const { turnItems } = yield* projections.getThreadRecords(threadId, ["turnItems"]);
        const narrated = turnItems.filter(
          (item) => item.type === "assistant_message" && item.progressUpdate === true,
        );
        assert.strictEqual(narrated.length, 0);
      }).pipe(Effect.provide(layer));
    }),
  );

  it.effect("skips unviewed delegated child threads and narrates them only when viewed", () =>
    Effect.gen(function* () {
      const startMs = Date.parse("2026-12-29T20:35:00.000Z");
      yield* TestClock.setTime(startMs);
      const startAt = DateTime.makeUnsafe(startMs);
      const calls = yield* Queue.unbounded<TextGeneration.RunProgressUpdateGenerationInput>();

      const layer = setupHarness((input) =>
        Queue.offer(calls, input).pipe(
          Effect.as({
            message: input.recentActivity.includes("mapping.ts")
              ? "Reviewing the mobile error mapping now."
              : "",
          }),
        ),
      );

      yield* Effect.gen(function* () {
        const viewers = yield* ThreadViewers.ThreadViewers;
        const projectId = ProjectId.make("project:narrator:child");
        const parentId = ThreadId.make("thread:narrator:parent");
        const childId = ThreadId.make("thread:narrator:child");
        const runId = RunId.make("run:narrator:child");

        yield* seedProjectAndThread({
          projectId,
          threadId: childId,
          runId,
          at: startAt,
          parentThreadId: parentId,
        });
        yield* emitWorkBurst({
          threadId: childId,
          runId,
          prefix: "child",
          at: DateTime.makeUnsafe(startMs + 20_000),
          reasoningText: "Inspecting mobile error strings.",
          editedFile: "/workspace/acvila/packages/client-runtime/src/connection/errors.ts",
        });
        yield* Layer.build(RunProgressNarrator.layer);

        // Unviewed child stays quiet even past 2 minutes.
        yield* TestClock.adjust("130 seconds");
        assert.strictEqual(yield* Queue.size(calls), 0);

        // Once a viewer opens the child thread and cooldown elapses, narration runs.
        const viewScope = yield* Scope.make();
        yield* viewers.view(childId).pipe(Scope.provide(viewScope));
        yield* TestClock.adjust("95 seconds");
        const request = yield* Queue.take(calls);
        assert.include(request.recentActivity, "errors.ts");
        yield* TestClock.adjust("4 minutes");
        assert.strictEqual(yield* Queue.size(calls), 0);
        yield* emitWorkBurst({
          threadId: childId,
          runId,
          prefix: "more-work",
          at: yield* DateTime.now,
          reasoningText: "Reviewing new error mappings.",
          editedFile: "/workspace/acvila/mapping.ts",
        });
        yield* TestClock.adjust("95 seconds");
        assert.strictEqual(yield* Queue.size(calls), 1);
        assert.include((yield* Queue.take(calls)).recentActivity, "mapping.ts");
        yield* Scope.close(viewScope, Exit.void);
      }).pipe(Effect.provide(layer));
    }),
  );
});
