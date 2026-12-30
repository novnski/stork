import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test(
  "Quoted thread search excludes longer words after an accent",
  WEB,
  async ({ acvila, app, browser, screen }) => {
    const project = await acvila.project("demo");
    await acvila.open("/");
    await screen.getByRole("combobox", "demo", { exact: true }).waitFor();
    const match = await acvila.thread({ project, title: "Open Cafe today", messages: ["Start"] });
    const longer = "Open Cafe\u0301teria";
    await acvila.thread({ project, title: longer, messages: ["Start"] });
    await acvila.open(match);
    await screen
      .getByRole("region", "Conversation", { exact: true })
      .getByText("first fixture turn complete")
      .waitFor();

    await browser.keyboard.press("ControlOrMeta+k");
    const palette = screen.getByRole("dialog", "Command palette");
    await palette.getByRole("combobox").fill("open cafe");
    await palette.getByText(longer, { exact: true }).waitFor();
    await palette.getByRole("combobox").fill('"open cafe"');
    await palette.getByText("Open Cafe today", { exact: true }).waitFor();

    await app.screenshot("quoted-title-results");
    await expect(palette.getByText(longer, { exact: true })).toHaveCount(0);
  },
);
