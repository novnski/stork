/// <reference lib="dom" />
import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test(
  "Widening the side panel reveals all tabs that fit",
  WEB,
  async ({ acvila, app, browser, screen }) => {
    const names = ["architecture", "configuration", "implementation", "troubleshooting"].map(
      (section) => `workspace-${section}-notes.txt`,
    );
    const project = await acvila.project(
      "demo",
      Object.fromEntries(names.map((name) => [name, name])),
    );
    const thread = await acvila.thread({
      project,
      title: "Workspace notes",
      messages: ["Start"],
    });
    await browser.setViewport({ width: 1440, height: 900 });
    await acvila.open(thread);
    await screen.getByRole("button", "Toggle right panel", { exact: true }).tap();
    await screen.getByRole("button", "Files F", { exact: true }).tap();
    for (const name of names) {
      await browser.keyboard.press("ControlOrMeta+p");
      await screen.getByPlaceholder("Search files…").fill(name);
      await screen.getByRole("option", name, { exact: false }).tap();
      await screen
        .getByRole("region", `Workspace panel: ${name}`, { exact: true })
        .waitFor({ state: "attached" });
    }
    const switcher = screen.getByRole("button", /^Open tabs/);
    await switcher.tap();
    const list = browser.locator("[data-right-panel-tab-list]");
    await list.getByRole("button", names[0]!, { exact: true }).click();
    await expect(switcher).toContainText(names[0]!);
    await app.screenshot("active-file-in-compact-panel");

    const drag = await browser.evaluate(() => {
      const handle = document.querySelector(
        '[data-preview-panel-mode="inline"] > [role="separator"]',
      )!;
      const box = handle.getBoundingClientRect();
      return { x: box.left + 2, y: box.top + 175 };
    });
    await browser.mouse.move(drag.x, drag.y);
    await browser.mouse.down();
    await browser.mouse.move(drag.x - 420, drag.y);
    await browser.mouse.up();
    await switcher.waitFor({ state: "hidden" });
    await list.getByRole("button", names[0]!, { exact: true }).waitFor();
    await app.screenshot("tabs-after-widening-panel");
    const visibleTabs = await browser.evaluate(() => {
      const strip = document.querySelector("[data-right-panel-tab-list]")!;
      const bounds = strip.getBoundingClientRect();
      return Array.from(strip.querySelectorAll("[data-active-tab]")).filter((tab) => {
        const box = tab.getBoundingClientRect();
        return box.width > 0 && box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
      }).length;
    });
    expect(visibleTabs).toBe(names.length);
  },
);
