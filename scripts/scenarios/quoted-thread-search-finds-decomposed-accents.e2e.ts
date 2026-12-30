import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test(
  "Quoted search finds messages with a decomposed accent before a space",
  WEB,
  async ({ acvila, app, browser, screen }) => {
    const project = await acvila.project("demo");
    await acvila.open("/");
    await screen.getByRole("combobox", "demo", { exact: true }).waitFor();
    for (const [title, message] of [
      ["First notes", "Café install"],
      ["Second notes", "Cafe\u0301 install"],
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
    await palette.getByRole("combobox").fill('"cafe install"');
    await palette.getByText("First notes", { exact: true }).waitFor();

    await app.screenshot("quoted-message-results");
    await expect(palette.getByText("Second notes", { exact: true })).toBeVisible();
  },
);
