import { afterEach, expect, it, vi } from "vite-plus/test";

// Keep config parsing independent of local env files and build credentials.
vi.mock("../../scripts/lib/public-config.ts", () => ({
  loadRepoEnv: () => ({
    ...(process.env.APP_VARIANT !== undefined ? { APP_VARIANT: process.env.APP_VARIANT } : {}),
    ...(process.env.ACVILA_APPLE_TEAM_ID !== undefined
      ? { ACVILA_APPLE_TEAM_ID: process.env.ACVILA_APPLE_TEAM_ID }
      : {}),
    ...(process.env.ACVILA_EAS_PROJECT_ID !== undefined
      ? { ACVILA_EAS_PROJECT_ID: process.env.ACVILA_EAS_PROJECT_ID }
      : {}),
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

async function loadConfig(variant: string | undefined) {
  vi.resetModules();
  vi.stubEnv("APP_VARIANT", variant);
  return (await import("./app.config.ts")).default;
}

it.each(["prod"])("rejects APP_VARIANT=%j before selecting production IDs", async (value) => {
  await expect(loadConfig(value)).rejects.toThrow(
    "APP_VARIANT must be development, preview, or production.",
  );
});

it.each([
  [undefined, "com.novnski.acvila"],
  ["production", "com.novnski.acvila"],
])("keeps the iOS and Android identifiers for APP_VARIANT=%j", async (value, identifier) => {
  const config = await loadConfig(value);
  expect(config.ios?.bundleIdentifier).toBe(identifier);
  expect(config.android?.package).toBe(identifier);
  expect(config.ios?.appleTeamId).toBeUndefined();
  expect(config.extra?.eas).toBeUndefined();
});

it("wires Apple Team ID and EAS project ID from environment when configured", async () => {
  vi.stubEnv("ACVILA_APPLE_TEAM_ID", "TEAM123456");
  vi.stubEnv("ACVILA_EAS_PROJECT_ID", "11111111-1111-4111-8111-111111111111");
  const config = await loadConfig("production");
  expect(config.ios?.appleTeamId).toBe("TEAM123456");
  expect(config.extra?.eas).toEqual({ projectId: "11111111-1111-4111-8111-111111111111" });
  expect(config.updates?.url).toBe("https://u.expo.dev/11111111-1111-4111-8111-111111111111");
});
