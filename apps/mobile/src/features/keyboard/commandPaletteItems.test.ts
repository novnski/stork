import { describe, expect, it } from "vite-plus/test";

import { filterCommandPaletteItems, type CommandPaletteItem } from "./commandPaletteItems";

const NOW = Date.UTC(2026, 9, 23);

function item(
  key: string,
  title: string,
  kind: CommandPaletteItem["kind"],
  searchTerms: string[] = [],
  extra: Partial<Pick<CommandPaletteItem, "category" | "searchOnly" | "secondary">> = {},
): CommandPaletteItem {
  return {
    key,
    title,
    kind,
    searchTerms,
    ...(kind === "thread" ? { threadSearch: { title, activityAt: NOW } } : {}),
    ...extra,
    run: () => {},
  };
}

const items = [
  item("new", "New chat in…", "action", ["project", "create"], { category: "chat-create" }),
  item("triage", "Triage an issue", "action", ["bug"], { category: "action", searchOnly: true }),
  item("files", "Go to file", "action", ["browse"], { category: "thread-action" }),
  item("settings", "Settings", "action", ["preferences"], { category: "setting" }),
  item("appearance", "Appearance", "action", ["theme"], { category: "setting" }),
  item("project", "Mobile app", "project", ["/workspaces/mobile", "new thread"]),
  item("siva:one", "Keyboard shortcuts", "thread"),
  item("mac:one", "Mobile app layout", "thread"),
  item("mac:open", "Current chat", "thread", [], { secondary: true }),
];
const keys = (results: ReadonlyArray<{ readonly key: string }>) =>
  results.map((entry) => entry.key);

describe("filterCommandPaletteItems", () => {
  it("ranks like the web palette, whole words first, with every token required", () => {
    // A thread active today outranks a project that matches as well, but not
    // one whose whole name was typed.
    expect(keys(filterCommandPaletteItems(items, "mobile", [], NOW))).toEqual([
      "mac:one",
      "project",
    ]);
    expect(keys(filterCommandPaletteItems(items, " MOBILE app ", [], NOW))).toEqual([
      "project",
      "mac:one",
    ]);
    expect(keys(filterCommandPaletteItems(items, "keyboard short", [], NOW))).toEqual(["siva:one"]);
    expect(keys(filterCommandPaletteItems(items, "triage", [], NOW))).toEqual(["triage"]);
  });

  it("scopes empty-query tabs cleanly and omits active thread and searchOnly items", () => {
    expect(keys(filterCommandPaletteItems(items, "", [], NOW, undefined, null, "all"))).toEqual([
      "siva:one",
      "mac:one",
      "new",
      "settings",
    ]);
    expect(keys(filterCommandPaletteItems(items, "", [], NOW, undefined, null, "chats"))).toEqual([
      "siva:one",
      "mac:one",
      "new",
    ]);
    expect(keys(filterCommandPaletteItems(items, "", [], NOW, undefined, null, "actions"))).toEqual(
      ["new", "files"],
    );
    expect(
      keys(filterCommandPaletteItems(items, "", [], NOW, undefined, null, "settings")),
    ).toEqual(["settings", "appearance"]);
  });
});
