import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test(
  "Quoted search finds messages with a decomposed accent inside a word",
  WEB,
  async ({ acvila, app, browser, screen }) => {
    const project = await acvila.project("demo");
    await acvila.open("/");
    await screen.getByRole("combobox", "demo", { exact: true }).waitFor();
    for (const [title, message] of [
      ["First notes", "résumé draft"],
      ["Second notes", "re\u0301sume\u0301 draft"],
    ] as const) {
      const thread = await acvila.thread({ project, title, messages: ["Start"] });
      await acvila.open(thread);
      await screen
        .getByRole("region", "Conversation", { exact: true })
        .getByText("first fixture turn complete")
        .waitFor();
      const composer = screen.getByRole("textbox");
      await composer.fill(message);
      await composer.press("Enter");
      await screen
        .getByRole("region", "Conversation", { exact: true })
        .getByText("second fixture turn complete")
        .waitFor();
    }

    await browser.keyboard.press("ControlOrMeta+k");
    const palette = screen.getByRole("dialog", "Command palette");
    await palette.getByRole("combobox").fill('"resume draft"');
    await palette.getByText("First notes", { exact: true }).waitFor();

    await app.screenshot("quoted-message-results");
    await expect(palette.getByText("Second notes", { exact: true })).toBeVisible();
  },
);
