import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { fetchLatestRelease } from "./releases";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchLatestRelease", () => {
  it("rejects a GitHub API error response instead of returning it as a release", async () => {
    vi.stubGlobal("sessionStorage", { getItem: () => null });
    vi.stubGlobal("fetch", async () =>
      Response.json({ message: "API rate limit exceeded" }, { status: 403 }),
    );

    await expect(fetchLatestRelease()).rejects.toThrow("403");
  });

  it("fetches and caches the latest stable release", async () => {
    const release = {
      tag_name: "v0.1.13",
      html_url: "https://github.com/novnski/acvila/releases/tag/v0.1.13",
      published_at: "2026-12-01T00:00:00Z",
      assets: [
        { name: "Acvila-0.1.13-x64.exe", browser_download_url: "https://example.com/x64.exe" },
      ],
    };
    const store = new Map<string, string>();
    const fetchMock = vi.fn(async () => Response.json(release));
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchLatestRelease()).resolves.toEqual(release);
    await expect(fetchLatestRelease()).resolves.toEqual(release);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/novnski/acvila/releases/latest",
    );
  });
});
