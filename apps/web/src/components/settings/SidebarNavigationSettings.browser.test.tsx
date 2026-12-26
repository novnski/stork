import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { SidebarNavigationSettings } from "./SidebarNavigationSettings";

const STORAGE_KEY = "acvila.hiddenNavigationEntries";

function withCleanHiddenEntries(): Disposable {
  localStorage.removeItem(STORAGE_KEY);
  return {
    [Symbol.dispose]() {
      localStorage.removeItem(STORAGE_KEY);
    },
  };
}

describe("SidebarNavigationSettings", () => {
  it("updates the footer preview when an entry is hidden and restored", async () => {
    using _cleanup = withCleanHiddenEntries();
    await page.viewport(900, 600);
    await using screen = await render(<SidebarNavigationSettings />);

    const issuesItem = screen.getByRole("button", { name: "Issues" });
    const previewIcons = () =>
      screen.container.querySelectorAll('[aria-label="Sidebar footer navigation preview"] svg')
        .length;
    await expect.element(issuesItem).toHaveAttribute("aria-pressed", "true");
    expect(previewIcons()).toBe(4);
    await userEvent.click(issuesItem);
    await expect.element(issuesItem).toHaveAttribute("aria-pressed", "false");
    expect(previewIcons()).toBe(3);
    const resetButton = screen.getByRole("button", { name: "Show all navigation entries" });
    await expect.element(resetButton).toBeVisible();
    await userEvent.click(resetButton);

    await expect.element(issuesItem).toHaveAttribute("aria-pressed", "true");
    expect(previewIcons()).toBe(4);
    await expect.element(resetButton).not.toBeInTheDocument();
  });
});
