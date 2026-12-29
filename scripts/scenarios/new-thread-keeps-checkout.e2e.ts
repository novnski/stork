import { ThreadId } from "@novnski/contracts/baseSchemas";
import { expect } from "e2e";
import * as Effect from "effect/Effect";

import { ACVILA_HOME } from "../e2e.config.ts";
import { rpcClient, runPromise, test, WEB } from "./acvila.ts";

test(
  "New thread keeps the current checkout with several open projects",
  WEB,
  async ({ acvila, app, browser, screen }) => {
    const project = await acvila.project("active-project", {
      "acvila.json": JSON.stringify({ defaultThreadEnvMode: "worktree" }),
    });
    const thread = await acvila.thread({ project, title: "Review", messages: ["Start"] });
    const checkout = (threadId: string) =>
      runPromise(
        Effect.gen(function* () {
          const client = yield* rpcClient(ACVILA_HOME, app.baseUrl);
          const { thread } = yield* client["orchestration.getThreadProjection"]({
            threadId: ThreadId.make(threadId),
          });
          return {
            projectId: thread.projectId,
            branch: thread.branch,
            worktreePath: thread.worktreePath,
          };
        }).pipe(Effect.scoped),
      );
    const source = await checkout(thread.threadId);
    if (!source.branch || !source.worktreePath)
      throw new Error("Expected a linked worktree for the source thread");
    await acvila.project("other-project");
    await acvila.open(thread);
    const editor = screen.getByTestId("composer-editor");
    await editor.fill("Keep this on the original thread");
    await browser.keyboard.press("ControlOrMeta+n");
    const picker = browser.locator("[data-draft-project-trigger]");
    const workspace = browser
      .locator('[data-composer-shortcut~="composer.workspace"]:visible')
      .first();
    const branch = browser
      .locator('[data-slot="combobox-trigger"][aria-label^="Branch:"]:visible')
      .first();

    await expect(picker).toContainText("active-project");
    await expect(workspace).toContainText("Current worktree");
    await expect(branch).toHaveAttribute("aria-label", `Branch: ${source.branch}`);
    await expect(editor).toHaveText("");
    await app.screenshot("linked-worktree");
    await browser.setViewport({ width: 780, height: 640 });
    await editor.fill("Keep this draft");
    await browser.keyboard.press("ControlOrMeta+n");
    await expect(editor).toHaveText("");
    await expect(picker).toContainText("active-project");
    await expect(branch).toHaveAttribute("aria-label", `Branch: ${source.branch}`);
    await app.screenshot("narrow-draft");
    await browser.back();
    await expect(editor).toHaveText("Keep this draft");
    await browser.back();
    await expect(editor).toHaveText("Keep this on the original thread");
    await browser.keyboard.press("ControlOrMeta+n");
    await expect(workspace).toContainText("Current worktree");
    await editor.fill("Work in this checkout");
    await editor.press("Enter");
    await browser.waitForURL(/\/(?!draft\/)[^/]+\/[^/]+$/);
    const newThreadId = decodeURIComponent(
      new URL(await browser.url()).pathname.split("/").at(-1)!,
    );
    expect(newThreadId).not.toBe(thread.threadId);
    expect(await checkout(newThreadId)).toEqual(source);
    await app.screenshot("sent-from-same-worktree");
  },
);
