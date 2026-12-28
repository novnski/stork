import { ThreadId } from "@novnski/contracts/baseSchemas";
import { expect } from "e2e";
import * as Effect from "effect/Effect";

import { ACVILA_HOME } from "../e2e.config.ts";
import { rpcClient, runPromise, test, WEB } from "./acvila.ts";

test(
  "The drawer removes a terminal closed by another client",
  WEB,
  async ({ acvila, app, screen }) => {
    const cwd = await acvila.project("demo");
    const thread = await acvila.thread({
      project: cwd,
      title: "Shared terminals",
      messages: ["first"],
    });
    const threadId = ThreadId.make(thread.threadId);
    const origin = app.baseUrl ?? "";
    const kept = "kept-shell";
    const closed = "closed-elsewhere";

    await runPromise(
      Effect.gen(function* () {
        const client = yield* rpcClient(ACVILA_HOME, origin);
        for (const terminalId of [kept, closed]) {
          yield* client["terminal.open"]({ threadId, terminalId, cwd });
        }
      }).pipe(Effect.scoped),
    );
    await acvila.open(thread);
    await screen.getByRole("button", "Toggle right panel").press("ControlOrMeta+j");
    await screen.getByRole("button", new RegExp(`^${kept}(?: |$)`)).tap();
    const closedTab = screen.getByRole("button", new RegExp(`^${closed}(?: |$)`));
    await closedTab.waitFor();

    await runPromise(
      Effect.gen(function* () {
        const client = yield* rpcClient(ACVILA_HOME, origin);
        yield* client["terminal.close"]({ threadId, terminalId: closed, deleteHistory: true });
      }).pipe(Effect.scoped),
    );

    await app.screenshot("after-close-from-another-client");
    await expect(closedTab).toBeHidden();
  },
);
