import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test(
  "A seeded thread opens by its link and shows its history",
  WEB,
  async ({ acvila, app, screen }) => {
    const project = await acvila.project("demo");
    const thread = await acvila.thread({
      project,
      title: "Earlier work",
      messages: ["first", "second"],
    });
    await acvila.open(thread);

    await expect(screen.getByText("second fixture turn complete", { exact: false })).toBeVisible();
    await app.screenshot("thread");
  },
);
