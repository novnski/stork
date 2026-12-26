import { expect } from "e2e";

import { test, WEB } from "./acvila.ts";

test("An invalid host filter keeps the Issues page open", WEB, async ({ acvila, app, browser }) => {
  await acvila.project("demo");
  await acvila.open("/issues?host=true");

  await app.screenshot("issues-invalid-host");
  await expect(browser.locator("h1")).toHaveText("Issues");
});
