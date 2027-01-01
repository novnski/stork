import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as RelayClient from "@novnski/shared/relayClient";
import * as HostProcess from "@novnski/shared/HostProcess";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as PersonalAccess from "./PersonalAccess.ts";

const ENVIRONMENT_ID = "0be1fde0-4191-4844-ac93-220c4100841e";
const TUNNEL_NAME = "acvila-17f721d579244939a0094d77";
const DOMAIN = "example.test";
const HOSTNAME = `${TUNNEL_NAME}.${DOMAIN}`;
const TUNNEL_ID = "34d38cf7-2fc0-4965-a9de-f47bd5f4f4e1";
const RECORD_ID = "4db14909a92595ee71f28594159afca1";
const ZONE_ID = "ba75bcfa4220b85be798b3b582dba3a8";
const PENDING_ZONE_ID = "3a70e4ba65a20b18b65cd8f7a5aae667";
const ACCOUNT_ID = "27f2c39d5fddddb64a50b7a54c0d2abf";

const DESCRIPTOR_BODY = JSON.stringify({
  environmentId: ENVIRONMENT_ID,
  label: "Test Mac",
  platform: { os: "darwin", arch: "arm64", machine: "laptop" },
  serverVersion: "0.1.25",
  orchestrationProtocolVersion: 2,
  databaseMigration: 181,
  capabilities: {},
});

const encoder = new TextEncoder();

function makeHandle(options: {
  readonly output?: string;
  readonly allOutput?: string;
  readonly exitCode?: Effect.Effect<number>;
  readonly staysRunning?: boolean;
}) {
  const stdout = options.output ? Stream.make(encoder.encode(options.output)) : Stream.empty;
  const all = options.allOutput
    ? Stream.make(encoder.encode(options.allOutput))
    : options.output
      ? Stream.make(encoder.encode(options.output))
      : Stream.empty;
  const exit = options.staysRunning
    ? Effect.never
    : (options.exitCode ?? Effect.succeed(0)).pipe(Effect.map(ChildProcessSpawner.ExitCode));
  return ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(42),
    exitCode: exit,
    exitStatus: exit.pipe(Effect.map((code) => ({ _tag: "Exited" as const, code }))),
    isRunning: Effect.succeed(options.staysRunning === true),
    kill: () => Effect.void,
    unref: Effect.succeed(Effect.void),
    stdin: Sink.drain,
    stdout,
    stderr: Stream.empty,
    all,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
  });
}

const seedTunnel = Effect.fn("PersonalAccessTest.seedTunnel")(function* (baseDir: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const personalDir = path.join(baseDir, "personal-access");
  yield* fs.makeDirectory(personalDir, { recursive: true });
  yield* fs.writeFileString(
    path.join(personalDir, "tunnel.json"),
    JSON.stringify({
      name: TUNNEL_NAME,
      domain: DOMAIN,
      zone: ZONE_ID,
      account: ACCOUNT_ID,
      tunnel: TUNNEL_ID,
      record: RECORD_ID,
      environmentId: ENVIRONMENT_ID,
      enabled: false,
    }),
  );
  yield* fs.writeFileString(path.join(personalDir, "connector.token"), "a".repeat(80));
  const cloudflaredPath = path.join(
    baseDir,
    "tools",
    "cloudflared",
    RelayClient.CLOUDFLARED_VERSION,
    "darwin-arm64",
    "cloudflared",
  );
  yield* fs.makeDirectory(path.dirname(cloudflaredPath), { recursive: true });
  yield* fs.writeFileString(cloudflaredPath, "cloudflared");
  yield* fs.chmod(cloudflaredPath, 0o755);
});

const writeExecutable = Effect.fn("PersonalAccessTest.writeExecutable")(function* (
  filePath: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fs.makeDirectory(path.dirname(filePath), { recursive: true });
  yield* fs.writeFileString(filePath, "#!/bin/sh\n");
  yield* fs.chmod(filePath, 0o755);
});

const layerTestSpawner = Layer.succeed(
  ChildProcessSpawner.ChildProcessSpawner,
  ChildProcessSpawner.make((command) =>
    Effect.sync(() => {
      if (ChildProcess.isStandardCommand(command) && command.args[0] === "version") {
        return makeHandle({
          output: `cloudflared version ${RelayClient.CLOUDFLARED_VERSION} (built 2026-01-01-00:00 UTC)\n`,
        });
      }
      return makeHandle({ staysRunning: true });
    }),
  ),
);

const layerHost = Layer.mergeAll(
  NodeServices.layer,
  NodeCrypto.layer,
  layerTestSpawner,
  Layer.succeed(HostProcess.Platform, "darwin"),
  Layer.succeed(HostProcess.Architecture, "arm64"),
  Layer.succeed(HostProcess.Environment, {}),
  ConfigProvider.layer(ConfigProvider.fromEnv({ env: {} })),
);

describe("PersonalAccess", () => {
  it.effect(
    "stays starting during tunnel warmup without polling local DNS, then goes online once Cloudflare answers",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const baseDir = yield* fs.makeTempDirectoryScoped();
        yield* seedTunnel(baseDir);

        let dohCall = 0;
        let originProbeCalls = 0;
        const directPublicRequests: Array<string> = [];

        const httpLayer = Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request) => {
            if (request.url.startsWith("http://127.0.0.1:")) {
              return Effect.succeed(
                HttpClientResponse.fromWeb(
                  request,
                  new Response(DESCRIPTOR_BODY, {
                    status: 200,
                    headers: { "content-type": "application/json" },
                  }),
                ),
              );
            }
            if (request.url.startsWith("https://cloudflare-dns.com/dns-query")) {
              dohCall += 1;
              const body =
                dohCall === 1
                  ? { Status: 3 }
                  : { Status: 0, Answer: [{ type: 1, data: "104.21.21.146" }] };
              return Effect.succeed(
                HttpClientResponse.fromWeb(
                  request,
                  new Response(JSON.stringify(body), {
                    status: 200,
                    headers: { "content-type": "application/dns-json" },
                  }),
                ),
              );
            }
            directPublicRequests.push(request.url);
            return Effect.fail(
              new HttpClientError.HttpClientError({
                reason: new HttpClientError.TransportError({
                  request,
                  cause: new Error("unexpected direct public lookup"),
                }),
              }),
            );
          }),
        );

        const service = yield* PersonalAccess.make({
          baseDir,
          homeDirectory: baseDir,
          allowed: Effect.succeed(true),
          port: Effect.succeed(3773),
          origin: {
            listen: () => Effect.void,
            probe: () =>
              Effect.sync(() => {
                originProbeCalls += 1;
                // First origin probe simulates HTTP 530 before cloudflared connects; second succeeds.
                return originProbeCalls >= 2;
              }),
          },
        }).pipe(Effect.provide(httpLayer));

        const initial = yield* service.command({
          action: "enable",
          zone: DOMAIN,
          environmentId: ENVIRONMENT_ID,
        });
        expect(initial).toEqual({
          phase: "starting",
          stage: "connecting",
          hostname: HOSTNAME,
        });

        // Attempt 1 (t=2s): DoH returns NXDOMAIN (no Answer) -> stays starting, does not query local DNS.
        yield* TestClock.adjust("2 seconds");
        expect(yield* service.command({ action: "status" })).toEqual({
          phase: "starting",
          stage: "checking-public-address",
          hostname: HOSTNAME,
        });
        expect(dohCall).toBe(1);
        expect(originProbeCalls).toBe(0);
        expect(directPublicRequests).toEqual([]);

        // Attempt 2 (t=4s): DoH has A record, origin returns false (530) -> stays starting, no local DNS lookup.
        yield* TestClock.adjust("2 seconds");
        expect(yield* service.command({ action: "status" })).toEqual({
          phase: "starting",
          stage: "checking-public-address",
          hostname: HOSTNAME,
        });
        expect(originProbeCalls).toBe(1);
        expect(directPublicRequests).toEqual([]);

        // Attempt 3 (t=6s): origin probe returns true -> online immediately.
        yield* TestClock.adjust("2 seconds");
        expect(yield* service.command({ action: "status" })).toEqual({
          phase: "online",
          hostname: HOSTNAME,
        });
        expect(originProbeCalls).toBe(2);
        expect(directPublicRequests).toEqual([]);

        yield* service.stop;
      }).pipe(Effect.scoped, Effect.provide(layerHost)),
  );

  it.effect(
    "falls back to direct HTTPS descriptor when DoH is unreachable and marks unreachable after warmup",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const baseDir = yield* fs.makeTempDirectoryScoped();
        yield* seedTunnel(baseDir);

        let allowDirectSuccess = false;
        const httpLayer = Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request) => {
            if (request.url.startsWith("http://127.0.0.1:")) {
              return Effect.succeed(
                HttpClientResponse.fromWeb(
                  request,
                  new Response(DESCRIPTOR_BODY, {
                    status: 200,
                    headers: { "content-type": "application/json" },
                  }),
                ),
              );
            }
            if (request.url.startsWith("https://cloudflare-dns.com/dns-query")) {
              return Effect.fail(
                new HttpClientError.HttpClientError({
                  reason: new HttpClientError.TransportError({
                    request,
                    cause: new Error("DoH blocked"),
                  }),
                }),
              );
            }
            return Effect.succeed(
              HttpClientResponse.fromWeb(
                request,
                allowDirectSuccess
                  ? new Response(DESCRIPTOR_BODY, {
                      status: 200,
                      headers: { "content-type": "application/json" },
                    })
                  : new Response("tunnel unavailable", { status: 530 }),
              ),
            );
          }),
        );

        const service = yield* PersonalAccess.make({
          baseDir,
          homeDirectory: baseDir,
          allowed: Effect.succeed(true),
          port: Effect.succeed(3773),
          origin: {
            listen: () => Effect.void,
            probe: () => Effect.succeed(false),
          },
        }).pipe(Effect.provide(httpLayer));

        yield* service.command({
          action: "enable",
          zone: DOMAIN,
          environmentId: ENVIRONMENT_ID,
        });

        // 9 attempts (t=18s) stay in starting.
        for (let i = 0; i < 9; i += 1) {
          yield* TestClock.adjust("2 seconds");
        }
        expect(yield* service.command({ action: "status" })).toEqual({
          phase: "starting",
          stage: "checking-public-address",
          hostname: HOSTNAME,
        });

        // 10th failed attempt (t=20s) moves to unreachable.
        yield* TestClock.adjust("2 seconds");
        expect(yield* service.command({ action: "status" })).toEqual({
          phase: "unreachable",
          stage: "checking-public-address",
          hostname: HOSTNAME,
        });

        // Recovery poll (5s later) succeeds via direct HTTPS fallback.
        allowDirectSuccess = true;
        yield* TestClock.adjust("5 seconds");
        expect(yield* service.command({ action: "status" })).toEqual({
          phase: "online",
          hostname: HOSTNAME,
        });

        yield* service.stop;
      }).pipe(Effect.scoped, Effect.provide(layerHost)),
  );

  it.effect(
    "preflights Cloudflare CLI, runs browser login with code extraction, and loads active and pending zones",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const baseDir = yield* fs.makeTempDirectoryScoped({ prefix: "acvila-pa-setup-" });
        const cfPath = path.join(baseDir, ".local", "bin", "cf");
        yield* writeExecutable(cfPath);

        let loggedIn = false;
        const finishLogin = yield* Deferred.make<number>();
        const loginOutputRead = yield* Deferred.make<void>();
        const zonesListed = yield* Deferred.make<void>();

        const setupSpawner = Layer.succeed(
          ChildProcessSpawner.ChildProcessSpawner,
          ChildProcessSpawner.make((command) =>
            Effect.sync(() => {
              if (!ChildProcess.isStandardCommand(command)) {
                return makeHandle({});
              }
              if (command.args[0] === "--version") {
                return makeHandle({ output: "1.4.0\n" });
              }
              expect(command.options.extendEnv).not.toBe(true);
              expect(command.options.env).toBeDefined();
              expect(command.options.env?.CLOUDFLARE_API_TOKEN).toBeUndefined();
              if (command.args[1] !== "create") {
                expect(command.args.slice(-2)).toEqual(["--profile", "acvila"]);
              }
              if (command.args[0] === "auth" && command.args[1] === "whoami") {
                return makeHandle({
                  output: JSON.stringify(
                    loggedIn
                      ? { authenticated: true, tokenValid: true, email: "owner@example.test" }
                      : { authenticated: false, error: "Not logged in" },
                  ),
                });
              }
              if (command.args[0] === "auth" && command.args[1] === "create") {
                expect(command.args.slice(2)).toEqual([
                  "acvila",
                  "--browser",
                  "--device",
                  "--scopes",
                  "user:read",
                  "account:read",
                  "zone:read",
                  "dns_records:read",
                  "dns_records:edit",
                  "argotunnel.read",
                  "argotunnel.write",
                ]);
                const loginOutput = Stream.concat(
                  Stream.make(
                    encoder.encode(
                      "Opening a link in your default browser: https://dash.cloudflare.com/oauth2/device?user_code=ABCD-EFGH\nCode: ABCD-EFGH\n",
                    ),
                  ),
                  Stream.fromEffect(Deferred.succeed(loginOutputRead, undefined)).pipe(
                    Stream.drain,
                  ),
                );
                const exit = Deferred.await(finishLogin).pipe(
                  Effect.map(ChildProcessSpawner.ExitCode),
                );
                return ChildProcessSpawner.makeHandle({
                  pid: ChildProcessSpawner.ProcessId(42),
                  exitCode: exit,
                  exitStatus: exit.pipe(Effect.map((code) => ({ _tag: "Exited" as const, code }))),
                  isRunning: Effect.succeed(false),
                  kill: () => Effect.void,
                  unref: Effect.succeed(Effect.void),
                  stdin: Sink.drain,
                  stdout: Stream.empty,
                  stderr: Stream.empty,
                  all: loginOutput,
                  getInputFd: () => Sink.drain,
                  getOutputFd: () => Stream.empty,
                });
              }
              if (command.args[0] === "zones" && command.args[1] === "list") {
                const zonesStream = Stream.concat(
                  Stream.make(
                    encoder.encode(
                      JSON.stringify([
                        {
                          id: ZONE_ID,
                          name: DOMAIN,
                          status: "active",
                          account: { id: ACCOUNT_ID },
                        },
                        {
                          id: PENDING_ZONE_ID,
                          name: "pending.test",
                          status: "initializing",
                          account: { id: ACCOUNT_ID },
                        },
                      ]),
                    ),
                  ),
                  Stream.fromEffect(Deferred.succeed(zonesListed, undefined)).pipe(Stream.drain),
                );
                return ChildProcessSpawner.makeHandle({
                  pid: ChildProcessSpawner.ProcessId(43),
                  exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
                  exitStatus: Effect.succeed({
                    _tag: "Exited" as const,
                    code: ChildProcessSpawner.ExitCode(0),
                  }),
                  isRunning: Effect.succeed(false),
                  kill: () => Effect.void,
                  unref: Effect.succeed(Effect.void),
                  stdin: Sink.drain,
                  stdout: zonesStream,
                  stderr: Stream.empty,
                  all: zonesStream,
                  getInputFd: () => Sink.drain,
                  getOutputFd: () => Stream.empty,
                });
              }
              return makeHandle({ staysRunning: true });
            }),
          ),
        );

        const service = yield* PersonalAccess.make({
          baseDir,
          homeDirectory: baseDir,
          allowed: Effect.succeed(true),
          port: Effect.succeed(3773),
          origin: {
            listen: () => Effect.void,
            probe: () => Effect.succeed(false),
          },
        }).pipe(
          Effect.provide(
            Layer.mergeAll(
              setupSpawner,
              Layer.succeed(
                HttpClient.HttpClient,
                HttpClient.make(() => Effect.die("unexpected http call")),
              ),
            ),
          ),
        );

        const signedOut = yield* service.command({ action: "preflight" });
        expect(signedOut.setup).toMatchObject({
          cli: "installed",
          cliVersion: "1.4.0",
          auth: "signed-out",
        });

        const signingIn = yield* service.command({ action: "login" });
        expect(signingIn.setup).toMatchObject({
          cli: "installed",
          auth: "signing-in",
        });

        yield* Deferred.await(loginOutputRead);
        const waiting = yield* service.command({ action: "status" });
        expect(waiting.setup).toMatchObject({
          auth: "signing-in",
          loginUrl: "https://dash.cloudflare.com/oauth2/device?user_code=ABCD-EFGH",
          loginCode: "ABCD-EFGH",
        });

        loggedIn = true;
        yield* Deferred.succeed(finishLogin, 0);
        yield* Deferred.await(zonesListed);
        // Wait for the fiber's final state update after zones list completes.
        yield* TestClock.adjust("1 millis");
        const signedIn = yield* service.command({ action: "status" });
        expect(signedIn.setup).toMatchObject({
          cli: "installed",
          cliVersion: "1.4.0",
          auth: "signed-in",
          accountEmail: "owner@example.test",
          pendingZones: ["pending.test"],
        });
        expect(signedIn.zones).toEqual([DOMAIN]);

        yield* service.stop;
      }).pipe(Effect.scoped, Effect.provide(layerHost)),
  );
});
