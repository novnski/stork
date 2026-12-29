/// <reference lib="dom" />
import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test(
  "Agent tasks follows the German language setting",
  WEB,
  async ({ acvila, app, browser, screen }) => {
    const project = await acvila.project("demo");
    const thread = await acvila.thread({ project, title: "Details", messages: ["Start"] });
    await acvila.open("/settings/general");
    await screen.getByLabel("Language", { exact: true }).tap({ timeout: 120_000 });
    await screen.getByText("Deutsch", { exact: true }).tap();
    await screen.getByLabel("Sprache", { exact: true }).waitFor();

    await acvila.open(thread);
    await screen.getByRole("button", "Übersicht", { exact: true }).tap();
    await browser.locator("[data-thread-details-card]").waitFor();
    await browser.evaluate(() => {
      const card = document.querySelector("[data-thread-details-card]");
      if (!card) throw new Error("Missing thread details");
      card.dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }),
      );
      return null;
    });
    await screen.getByText("In Thread-Details anzeigen", { exact: true }).waitFor();

    await app.screenshot("german-thread-details-options");
    await expect(screen.getByRole("menuitemcheckbox", "Agent tasks", { exact: true })).toHaveCount(
      0,
    );
    await expect(
      screen.getByRole("menuitemcheckbox", "Aufgaben des Agenten", { exact: true }),
    ).toHaveCount(1);
  },
);
