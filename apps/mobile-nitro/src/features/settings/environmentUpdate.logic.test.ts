import { describe, expect, it } from "@effect/vitest";

import { newerRelease, releasesFromFeed } from "./environmentUpdate.logic.ts";

describe("releasesFromFeed", () => {
  it("reads release tags from GitHub's Atom feed in order", () => {
    const feed = [
      "<entry><id>tag:github.com,2008:Repository/123/v0.0.30-preview.20261126.1</id></entry>",
      "<entry><id>tag:github.com,2008:Repository/123/v0.0.29</id></entry>",
    ].join("");
    expect(releasesFromFeed(feed)).toEqual([
      { tag_name: "v0.0.30-preview.20261126.1" },
      { tag_name: "v0.0.29" },
    ]);
  });
});

describe("newerRelease", () => {
  it.each([
    ["offers a newer release on the same channel", "0.0.28", [{ tag_name: "v0.0.29" }], "0.0.29"],
    ["is null when already on the newest release", "0.0.29", [{ tag_name: "v0.0.29" }], null],
    [
      "ignores nightly tags for stable hosts",
      "0.0.28",
      [{ tag_name: "v0.0.30-nightly.20261126.1" }],
      undefined,
    ],
    [
      "picks a newer stable release past nightly tags",
      "0.0.28",
      [{ tag_name: "v0.0.30-nightly.20261126.1" }, { tag_name: "v0.0.29" }],
      "0.0.29",
    ],
    [
      "skips preview tags for stable hosts",
      "0.0.28",
      [{ tag_name: "v0.0.30-preview.20261126.1" }],
      undefined,
    ],
    [
      "offers a newer preview release on the preview channel",
      "0.0.29-preview.20261125.1",
      [{ tag_name: "v0.0.30-preview.20261126.1" }, { tag_name: "v0.0.29" }],
      "0.0.30-preview.20261126.1",
    ],
    ["skips drafts", "0.0.28", [{ tag_name: "v0.0.29", draft: true }], undefined],
  ])("%s", (_name, current, releases, expected) => {
    expect(newerRelease(current, releases)).toBe(expected);
  });
});
