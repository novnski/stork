import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { LINK_MCP_SERVER_NAME } from "@novnski/contracts/linkMcp";
import * as HostProcess from "@novnski/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as ServerConfig from "../config.ts";
import * as ProcessRunner from "../processRunner.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as LinkMcp from "./LinkMcp.ts";
import {
  parseLinkAuthRefreshOutput,
  parseLinkConnectionsOutput,
  parseSha256Sums,
} from "./LinkMcp.ts";

const makeProcessOutput = (stdout: string, code = 0): ProcessRunner.ProcessRunOutput => ({
  stdout,
  stderr: "",
  code: code as ProcessRunner.ProcessRunOutput["code"],
  timedOut: false,
  stdoutTruncated: false,
  stderrTruncated: false,
  stdoutInvalidUtf8: false,
  stderrInvalidUtf8: false,
});

it("parses SHA256SUMS, Link connections, and validates auth refresh URLs", () => {
  const hash = "148ded50b0e3d0f2e305aae25b6af6313fcb5345759dc692fa05ba4d00bbf2b7";
  expect(
    parseSha256Sums(
      `${hash}  link-aarch64-apple-darwin.tar.gz\n`,
      "link-aarch64-apple-darwin.tar.gz",
    ),
  ).toBe(hash);
  expect(
    parseSha256Sums(`${hash}  other.tar.gz\n`, "link-aarch64-apple-darwin.tar.gz"),
  ).toBeUndefined();

  const connections = parseLinkConnectionsOutput(
    JSON.stringify({
      connections: [
        {
          address: "tools.cloudflare_mcp.user.default",
          integration: "cloudflare_mcp",
          label: "Cloudflare",
          name: "default",
          owner: "user",
          transport: "remote",
          host: "mcp.cloudflare.com",
          toolCount: 8,
          auth: { state: "expired", method: "oauth", canRefresh: true },
          capabilities: { auth: true, refresh: true },
        },
        {
          address: "tools.github_remote_mcp.org.default",
          integration: "github_remote_mcp",
          label: "GitHub Remote",
          name: "default",
          owner: "org",
          transport: "stdio",
          toolCount: 47,
          auth: { state: "connected", method: "helper", canRefresh: true },
          capabilities: { auth: false, refresh: true },
        },
      ],
    }),
  );
  expect(connections).toHaveLength(2);
  expect(connections[0]).toMatchObject({
    label: "Cloudflare",
    host: "mcp.cloudflare.com",
    toolCount: 8,
    authState: "expired",
    canRefreshAuth: true,
  });

  // Only http/https sign-in URLs are accepted.
  expect(
    parseLinkAuthRefreshOutput(
      JSON.stringify({
        connections: [{ state: "pending", authUrl: "javascript:alert(1)" }],
      }),
    ),
  ).toEqual({ refreshed: false });
  expect(
    parseLinkAuthRefreshOutput(
      JSON.stringify({
        connections: [{ state: "pending", authUrl: "http://127.0.0.1:4789/oauth/start/abc" }],
      }),
    ),
  ).toEqual({ authUrl: "http://127.0.0.1:4789/oauth/start/abc", refreshed: false });
});

it.effect(
  "auto-configures detected mlink once and respects subsequent disable/removal opt-out",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "link-mcp-test-" });
      const home = path.join(root, "home");
      const binDir = path.join(home, ".local", "bin");
      const mlinkPath = path.join(binDir, "mlink");
      yield* fs.makeDirectory(binDir, { recursive: true });
      yield* fs.writeFileString(mlinkPath, "#!/bin/sh\n");

      const runnerLayer = Layer.succeed(ProcessRunner.ProcessRunner, {
        run: ({ args }) => {
          if (args[0] === "--version") return Effect.succeed(makeProcessOutput("mlink 0.3.0\n"));
          if (args[0] === "service" && args[1] === "status") {
            return Effect.succeed(
              makeProcessOutput(
                JSON.stringify({
                  status: "running",
                  manager: "launchd",
                  url: "http://127.0.0.1:4789",
                  health: { version: "0.3.0" },
                }),
              ),
            );
          }
          if (args[0] === "status") {
            return Effect.succeed(
              makeProcessOutput(
                JSON.stringify({
                  version: "0.3.0",
                  dataDir: path.join(home, ".link"),
                  appsCount: 2,
                  toolsCount: 39,
                  pendingApprovals: 0,
                }),
              ),
            );
          }
          if (args[0] === "connections") {
            return Effect.succeed(
              makeProcessOutput(
                JSON.stringify({
                  connections: [
                    {
                      address: "tools.cloudflare_mcp.user.default",
                      integration: "cloudflare_mcp",
                      label: "Cloudflare",
                      name: "default",
                      owner: "user",
                      transport: "remote",
                      host: "mcp.cloudflare.com",
                      toolCount: 8,
                      auth: { state: "connected", canRefresh: true },
                      capabilities: { auth: true, refresh: true },
                    },
                  ],
                }),
              ),
            );
          }
          return Effect.succeed(makeProcessOutput("{}"));
        },
      });

      const settingsLayer = ServerSettings.ServerSettingsService.layerTest({});
      const configLayer = ServerConfig.ServerConfig.layerTest(root, { prefix: "link-mcp-cfg-" });
      const httpLayer = Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 404 }))),
        ),
      );
      const fullLayer = LinkMcp.layer.pipe(
        Layer.provideMerge(settingsLayer),
        Layer.provideMerge(configLayer),
        Layer.provideMerge(runnerLayer),
        Layer.provideMerge(httpLayer),
        Layer.provideMerge(NodeServices.layer),
      );

      yield* Effect.gen(function* () {
        const linkMcp = yield* LinkMcp.LinkMcp;
        const settings = yield* ServerSettings.ServerSettingsService;

        const first = yield* linkMcp.status;
        expect(first.installed).toBe(true);
        expect(first.installSource).toBe("system");
        expect(first.binaryPath).toBe(mlinkPath);
        expect(first.enabledInAcvila).toBe(true);
        expect(first.connections).toHaveLength(1);
        expect((yield* settings.getSettings).mcpServers[LINK_MCP_SERVER_NAME]).toMatchObject({
          enabled: true,
          transport: { type: "stdio", command: mlinkPath, args: ["mcp"] },
        });

        // Turning off sets linkAutoSetupDismissed and does not re-enable on subsequent status reads.
        const disabled = yield* linkMcp.setEnabled(false);
        expect(disabled.enabledInAcvila).toBe(false);
        expect(disabled.autoSetupDismissed).toBe(true);

        // Removing `link` from settings also keeps it dismissed.
        yield* settings.updateSettings({ mcpServers: { [LINK_MCP_SERVER_NAME]: null } });
        const afterRemove = yield* linkMcp.status;
        expect(afterRemove.configuredInAcvila).toBe(false);
        expect(afterRemove.enabledInAcvila).toBe(false);
        expect(afterRemove.autoSetupDismissed).toBe(true);
      }).pipe(
        Effect.provideService(HostProcess.HomeDirectory, home),
        Effect.provideService(HostProcess.Platform, "darwin"),
        Effect.provideService(HostProcess.Architecture, "arm64"),
        Effect.provideService(HostProcess.Environment, { PATH: binDir }),
        Effect.provide(fullLayer),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect("fails closed on SHA-256 mismatch during install without falling back to npm", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "link-mcp-sha-" });
    const home = path.join(root, "home");
    yield* fs.makeDirectory(home, { recursive: true });

    let npmCalled = false;
    const runnerLayer = Layer.succeed(ProcessRunner.ProcessRunner, {
      run: ({ command }) => {
        if (command === "npm" || command === "pnpm") npmCalled = true;
        return Effect.succeed(makeProcessOutput(""));
      },
    });
    const httpLayer = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) => {
        if (request.url.endsWith("/SHA256SUMS")) {
          return Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              new Response(`${"0".repeat(64)}  link-x86_64-pc-windows-msvc.zip\n`, { status: 200 }),
            ),
          );
        }
        return Effect.succeed(
          HttpClientResponse.fromWeb(request, new Response("tampered-archive", { status: 200 })),
        );
      }),
    );
    const fullLayer = LinkMcp.layer.pipe(
      Layer.provideMerge(ServerSettings.ServerSettingsService.layerTest({})),
      Layer.provideMerge(
        ServerConfig.ServerConfig.layerTest(root, { prefix: "link-mcp-sha-cfg-" }),
      ),
      Layer.provideMerge(runnerLayer),
      Layer.provideMerge(httpLayer),
      Layer.provideMerge(NodeServices.layer),
    );

    const exit = yield* Effect.gen(function* () {
      const linkMcp = yield* LinkMcp.LinkMcp;
      return yield* Effect.exit(linkMcp.install());
    }).pipe(
      Effect.provideService(HostProcess.HomeDirectory, home),
      Effect.provideService(HostProcess.Platform, "win32"),
      Effect.provideService(HostProcess.Architecture, "x64"),
      Effect.provideService(HostProcess.Environment, { PATH: "" }),
      Effect.provide(fullLayer),
    );

    expect(exit._tag).toBe("Failure");
    if (exit._tag === "Failure") {
      const failure = exit.cause.reasons.find((reason) => reason._tag === "Fail")?.error;
      expect(failure).toMatchObject({ _tag: "LinkMcpError", reason: "checksum_mismatch" });
    }
    expect(npmCalled).toBe(false);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
