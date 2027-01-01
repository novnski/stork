import { fetchRemoteEnvironmentDescriptor } from "@novnski/client-runtime/environment";
import type {
  PersonalAccessCommand,
  PersonalAccessSetup,
  PersonalAccessStage,
  PersonalAccessState,
} from "@novnski/contracts/ipc";
import { writeFileStringAtomically } from "@novnski/shared/atomicWrite";
import * as HostProcess from "@novnski/shared/HostProcess";
import * as RelayClient from "@novnski/shared/relayClient";
import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Schedule from "effect/Schedule";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopManagedPolicy from "../app/DesktopManagedPolicy.ts";
import * as DesktopServerExposure from "./DesktopServerExposure.ts";
import * as Origin from "./PersonalAccessOrigin.ts";

const resourceId = Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/u));
const tunnelId = Schema.String.check(Schema.isUUID());
const Zone = Schema.Struct({
  id: resourceId,
  name: Schema.String,
  status: Schema.String,
  account: Schema.Struct({ id: resourceId }),
});
const Whoami = Schema.Struct({
  authenticated: Schema.Boolean,
  tokenValid: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
  email: Schema.optionalKey(Schema.String),
});
const Saved = Schema.Struct({
  name: Schema.String.check(Schema.isPattern(/^acvila-[a-f0-9]{24}$/u)),
  domain: Schema.String.check(Schema.isPattern(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/u)),
  zone: resourceId,
  account: resourceId,
  tunnel: tunnelId,
  record: Schema.NullOr(resourceId),
  environmentId: Schema.String,
  enabled: Schema.Boolean,
});
type Saved = typeof Saved.Type;
const hostnameOf = (saved: Saved) => `${saved.name}.${saved.domain}`;
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const decodeToken = Schema.decodeEffect(Schema.fromJsonString(Schema.String));
const dnsResponse = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    Answer: Schema.optionalKey(
      Schema.Array(Schema.Struct({ type: Schema.Number, data: Schema.String })),
    ),
  }),
);
const INITIAL_PROBE_DELAY = "2 seconds";
const STARTUP_PROBE_INTERVAL = "2 seconds";
const STARTUP_PROBE_ATTEMPTS = 10;
const RECOVERY_PROBE_INTERVAL = "5 seconds";
const RECOVERY_PROBE_ATTEMPTS = 34;
const UNREACHABLE_PROBE_INTERVAL = "15 seconds";
const ONLINE_PROBE_INTERVAL = "2 minutes";
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/u;
const ANSI_ESCAPE = /\x1B\[[0-9;]*[A-Za-z]/gu;
const CLOUDFLARE_LOGIN_URL = /https:\/\/dash\.cloudflare\.com\/[^\s"'<>)]+/u;
const DEVICE_CODE_PATTERN = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/u;
const CF_PROFILE = "acvila";
const CF_SCOPES = [
  "user:read",
  "account:read",
  "zone:read",
  "dns_records:read",
  "dns_records:edit",
  "argotunnel.read",
  "argotunnel.write",
];
const decodeSaved = Schema.decodeUnknownEffect(Schema.fromJsonString(Saved));
const decodeZones = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Zone)));
const decodeWhoami = Schema.decodeUnknownEffect(Schema.fromJsonString(Whoami));
const Tunnel = Schema.Struct({ id: tunnelId, name: Schema.String });
const RecordInfo = Schema.Struct({ id: resourceId, name: Schema.String, content: Schema.String });
const decodeTunnel = Schema.decodeEffect(Schema.fromJsonString(Tunnel));
const decodeRecord = Schema.decodeEffect(Schema.fromJsonString(RecordInfo));
const decodeTunnels = Schema.decodeEffect(Schema.fromJsonString(Schema.Array(Tunnel)));
const decodeRecords = Schema.decodeEffect(Schema.fromJsonString(Schema.Array(RecordInfo)));

class AccessError extends Schema.TaggedError<AccessError>()("PersonalAccessError", {
  message: Schema.String,
}) {}

const isAccessError = Schema.is(AccessError);

interface ResolvedCf {
  readonly executablePath: string;
  readonly version: string;
}

interface CliInstaller {
  readonly executable: string;
  readonly args: ReadonlyArray<string>;
  readonly env?: Readonly<Record<string, string>>;
}

function parseLoginPrompt(raw: string): {
  readonly loginUrl?: string;
  readonly loginCode?: string;
} {
  const text = raw.replaceAll(ANSI_ESCAPE, "");
  const urlMatch = CLOUDFLARE_LOGIN_URL.exec(text)?.[0];
  let loginUrl: string | undefined;
  let loginCode: string | undefined;
  if (urlMatch) {
    const parsed = URL.parse(urlMatch);
    if (parsed && parsed.protocol === "https:" && parsed.hostname === "dash.cloudflare.com") {
      loginUrl = parsed.href;
      const paramCode = parsed.searchParams.get("user_code")?.trim();
      if (paramCode && /^[A-Za-z0-9-]{4,16}$/u.test(paramCode)) {
        loginCode = paramCode;
      }
    }
  }
  if (!loginCode) {
    const codeMatch = DEVICE_CODE_PATTERN.exec(text)?.[1];
    if (codeMatch) loginCode = codeMatch;
  }
  return {
    ...(loginUrl ? { loginUrl } : {}),
    ...(loginCode ? { loginCode } : {}),
  };
}

function buildState(
  base: PersonalAccessState,
  patch: {
    readonly phase?: PersonalAccessState["phase"];
    readonly stage?: PersonalAccessStage | null;
    readonly hostname?: string | null;
    readonly zones?: ReadonlyArray<string> | null;
    readonly setup?: PersonalAccessSetup | null;
    readonly error?: string | null;
  },
): PersonalAccessState {
  const phase = patch.phase ?? base.phase;
  const stage = patch.stage === null ? undefined : (patch.stage ?? base.stage);
  const hostname = patch.hostname === null ? undefined : (patch.hostname ?? base.hostname);
  const zones = patch.zones === null ? undefined : (patch.zones ?? base.zones);
  const setup = patch.setup === null ? undefined : (patch.setup ?? base.setup);
  const error = patch.error === null ? undefined : (patch.error ?? base.error);
  return {
    phase,
    ...(stage !== undefined ? { stage } : {}),
    ...(hostname !== undefined ? { hostname } : {}),
    ...(zones !== undefined ? { zones } : {}),
    ...(setup !== undefined ? { setup } : {}),
    ...(error !== undefined ? { error } : {}),
  };
}

export class PersonalAccess extends Context.Service<
  PersonalAccess,
  {
    readonly command: (input: PersonalAccessCommand) => Effect.Effect<PersonalAccessState>;
    readonly resume: Effect.Effect<void>;
    readonly stop: Effect.Effect<void>;
  }
>()("@novnski/desktop/backend/PersonalAccess") {}

export const make = Effect.fn("PersonalAccess.make")(function* (options: {
  baseDir: string;
  homeDirectory: string;
  allowed: Effect.Effect<boolean>;
  port: Effect.Effect<number>;
  origin?: {
    readonly listen: typeof Origin.listen;
    readonly probe: typeof Origin.probe;
  };
}) {
  const origin = options.origin ?? Origin;
  const scope = yield* Effect.scope;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const random = yield* SecureRandom.SecureRandom;
  const http = yield* HttpClient.HttpClient;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const client = yield* RelayClient.RelayClient.pipe(
    Effect.provide(RelayClient.layerCloudflared({ baseDir: options.baseDir })),
  );
  const directory = path.join(options.baseDir, "personal-access");
  const managedCfDir = path.join(options.baseDir, "tools", "cloudflare-cli");
  const managedCf = path.join(managedCfDir, "node_modules", ".bin", "cf");
  const file = path.join(directory, "tunnel.json");
  const tokenPath = path.join(directory, "connector.token");
  const socket = path.join(directory, "origin.sock");
  // An inherited API token takes precedence over cf's explicit OAuth profile.
  const host = yield* HostProcess.Environment;
  const toolEnv = {
    HOME: options.homeDirectory,
    PATH: host.PATH,
    TMPDIR: host.TMPDIR,
    LANG: host.LANG,
    USER: host.USER,
  };
  const localCf = path.join(options.homeDirectory, ".local", "bin", "cf");
  const lock = yield* Semaphore.make(1);
  let worker: Fiber.Fiber<void> | undefined;
  let setupFiber: Fiber.Fiber<void> | undefined;
  let state: PersonalAccessState = { phase: "off" };

  const write = (filePath: string, contents: string) =>
    writeFileStringAtomically({ filePath, contents }).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
    );
  const save = (value: Saved) => write(file, JSON.stringify(value));
  const load = Effect.gen(function* () {
    return (yield* fs.exists(file))
      ? yield* decodeSaved(yield* fs.readFileString(file))
      : undefined;
  });

  const isExecutableFile = Effect.fn("PersonalAccess.isExecutableFile")(function* (
    executablePath: string,
  ) {
    const info = yield* fs.stat(executablePath).pipe(Effect.option);
    if (info._tag !== "Some" || info.value.type !== "File") return false;
    return (info.value.mode & 0o111) !== 0;
  });

  const searchDirectories = Effect.gen(function* () {
    const env = yield* HostProcess.Environment;
    const rawPath = env.PATH ?? "";
    const dirs = [
      path.join(options.homeDirectory, ".local", "bin"),
      "/opt/homebrew/bin",
      "/usr/local/bin",
      ...rawPath.split(":").filter((entry) => entry.length > 0),
    ];
    return [...new Set(dirs)];
  });

  const findBinary = Effect.fn("PersonalAccess.findBinary")(function* (name: string) {
    for (const dir of yield* searchDirectories) {
      const candidate = path.join(dir, name);
      if (yield* isExecutableFile(candidate)) return candidate;
    }
    return null;
  });

  const probeCfBinary = Effect.fn("PersonalAccess.probeCfBinary")(
    function* (executablePath: string) {
      const child = yield* spawner.spawn(
        ChildProcess.make(executablePath, ["--version"], {
          cwd: options.homeDirectory,
          env: toolEnv,
          forceKillAfter: "2 seconds",
          stdin: "ignore",
          stderr: "ignore",
        }),
      );
      const output = (yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)).trim();
      if (Number(yield* child.exitCode) !== 0) return null;
      const versionLine = output.split("\n")[0]?.trim() ?? "";
      if (!SEMVER_PATTERN.test(versionLine)) return null;
      return { executablePath, version: versionLine } satisfies ResolvedCf;
    },
    Effect.scoped,
    Effect.timeout("5 seconds"),
    Effect.orElseSucceed(() => null),
  );

  const resolveCf = Effect.fn("PersonalAccess.resolveCf")(function* () {
    const dirs = yield* searchDirectories;
    const candidates = [
      ...new Set([
        managedCf,
        localCf,
        ...dirs.flatMap((dir) => [path.join(dir, "cf"), path.join(dir, "cloudflare")]),
      ]),
    ];
    for (const candidate of candidates) {
      if (!(yield* isExecutableFile(candidate))) continue;
      const verified = yield* probeCfBinary(candidate);
      if (verified) return verified;
    }
    return null;
  });

  const findCliInstallers = Effect.fn("PersonalAccess.findCliInstallers")(function* () {
    const installers: Array<CliInstaller> = [];
    const brew = yield* findBinary("brew");
    if (brew) {
      installers.push({
        executable: brew,
        args: ["install", "cloudflare-cli"],
        env: { HOMEBREW_NO_AUTO_UPDATE: "1" },
      });
    }
    const npm = yield* findBinary("npm");
    if (npm) {
      installers.push({
        executable: npm,
        args: ["install", "--no-audit", "--no-fund", "--prefix", managedCfDir, "cf"],
      });
    }
    const pnpm = yield* findBinary("pnpm");
    if (pnpm) {
      installers.push({
        executable: pnpm,
        args: ["add", "--dir", managedCfDir, "cf"],
      });
    }
    return installers;
  });

  const cf = Effect.fn("PersonalAccess.cloudflare")(
    function* (args: string[], account?: string) {
      const resolved = yield* resolveCf();
      const executable = resolved?.executablePath ?? ((yield* fs.exists(localCf)) ? localCf : "cf");
      const command = ChildProcess.make(executable, [...args, "--profile", CF_PROFILE], {
        cwd: options.homeDirectory,
        forceKillAfter: "2 seconds",
        stdin: "ignore",
        stderr: "ignore",
        env: { ...toolEnv, CLOUDFLARE_ACCOUNT_ID: account },
      });
      const child = yield* spawner.spawn(command);
      const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString);
      if (Number(yield* child.exitCode) !== 0) {
        return yield* new AccessError({
          message: `Cloudflare rejected ${args.slice(0, 2).join(" ")}. Check cf login and permissions.`,
        });
      }
      return output.trim();
    },
    Effect.scoped,
    Effect.timeout("30 seconds"),
  );

  const listAllZones = cf(["zones", "list"]).pipe(Effect.flatMap(decodeZones));
  const zones = listAllZones.pipe(Effect.map((rows) => rows.filter((z) => z.status === "active")));

  const inspectSetup = Effect.fn("PersonalAccess.inspectSetup")(function* () {
    const installers = yield* findCliInstallers();
    const canInstallCli = installers.length > 0;
    const resolved = yield* resolveCf();
    if (!resolved) {
      return {
        setup: { cli: "missing", canInstallCli, auth: "signed-out" } satisfies PersonalAccessSetup,
        zones: undefined as ReadonlyArray<string> | undefined,
        error: undefined as string | undefined,
      };
    }
    const whoami = yield* cf(["auth", "whoami", "--json"]).pipe(
      Effect.flatMap(decodeWhoami),
      Effect.orElseSucceed(() => null),
    );
    if (!whoami || !whoami.authenticated || whoami.tokenValid === false) {
      return {
        setup: {
          cli: "installed",
          cliVersion: resolved.version,
          canInstallCli,
          auth: "signed-out",
        } satisfies PersonalAccessSetup,
        zones: undefined as ReadonlyArray<string> | undefined,
        error: undefined as string | undefined,
      };
    }
    const listed = yield* listAllZones.pipe(
      Effect.map((rows) => ({ ok: true as const, rows })),
      Effect.catch((cause) =>
        Effect.succeed({
          ok: false as const,
          error: isAccessError(cause)
            ? cause.message
            : "Could not load Cloudflare domains. Check your Cloudflare permissions and try again.",
        }),
      ),
    );
    if (!listed.ok) {
      return {
        setup: {
          cli: "installed",
          cliVersion: resolved.version,
          canInstallCli,
          auth: "signed-in",
          ...(whoami.email ? { accountEmail: whoami.email } : {}),
        } satisfies PersonalAccessSetup,
        zones: [] as ReadonlyArray<string>,
        error: listed.error,
      };
    }
    const activeZones = listed.rows.filter((z) => z.status === "active").map((z) => z.name);
    const pendingZones = listed.rows.filter((z) => z.status !== "active").map((z) => z.name);
    return {
      setup: {
        cli: "installed",
        cliVersion: resolved.version,
        canInstallCli,
        auth: "signed-in",
        ...(whoami.email ? { accountEmail: whoami.email } : {}),
        ...(pendingZones.length > 0 ? { pendingZones } : {}),
      } satisfies PersonalAccessSetup,
      zones: activeZones,
      error: undefined as string | undefined,
    };
  });

  const descriptor = (url: string) =>
    fetchRemoteEnvironmentDescriptor({ httpBaseUrl: url, timeoutMs: 6_000, hedge: false }).pipe(
      Effect.provideService(HttpClient.HttpClient, http),
      Effect.timeout("6 seconds"),
    );

  const publicProbe = Effect.fn("PersonalAccess.publicProbe")(function* (
    hostname: string,
    id: string,
  ) {
    const response = yield* http
      .execute(
        HttpClientRequest.get("https://cloudflare-dns.com/dns-query", {
          urlParams: { name: hostname, type: "A" },
          headers: { accept: "application/dns-json" },
        }),
      )
      .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));
    const addresses = yield* dnsResponse(response);
    const address = addresses.Answer?.find((answer) => answer.type === 1);
    return address ? yield* origin.probe(hostname, address.data, id) : false;
  }, Effect.timeout("6 seconds"));

  const remove = Effect.fn("PersonalAccess.remove")(function* (saved: Saved) {
    if (saved.record) {
      const records = yield* decodeRecords(
        yield* cf(
          [
            "dns",
            "records",
            "list",
            "--zone",
            saved.zone,
            "--name",
            hostnameOf(saved),
            "--type",
            "CNAME",
          ],
          saved.account,
        ),
      );
      const record = records.find((candidate) => candidate.id === saved.record);
      if (record) {
        if (
          record.name !== hostnameOf(saved) ||
          record.content !== saved.tunnel + ".cfargotunnel.com"
        ) {
          return yield* new AccessError({
            message: "The DNS record has changed. It was left untouched.",
          });
        }
        yield* cf(
          ["dns", "records", "delete", record.id, "--zone", saved.zone, "--force"],
          saved.account,
        );
      }
      yield* save({ ...saved, record: null, enabled: false });
    }
    const tunnels = yield* decodeTunnels(
      yield* cf(["tunnels", "list", "--uuid", saved.tunnel, "--is-deleted=false"], saved.account),
    );
    const tunnel = tunnels.find((candidate) => candidate.id === saved.tunnel);
    if (tunnel) {
      if (tunnel.name !== saved.name)
        return yield* new AccessError({
          message: "The tunnel was renamed. It was left untouched.",
        });
      yield* cf(["tunnels", "delete", tunnel.id, "--force"], saved.account).pipe(
        Effect.retry({ times: 3, schedule: Schedule.spaced("2 seconds") }),
      );
    }
    yield* fs.remove(tokenPath, { force: true });
    yield* fs.remove(file, { force: true });
  });

  const provision = Effect.fn("PersonalAccess.provision")(function* (
    domain: string,
    environmentId: string,
  ) {
    const zone = (yield* zones).find((z) => z.name === domain);
    if (!zone) return yield* new AccessError({ message: "Choose an active Cloudflare domain." });
    const name = "acvila-" + (yield* random.uuidV4()).replaceAll("-", "").slice(0, 24);
    const account = zone.account.id;
    const tunnel = yield* decodeTunnel(
      yield* cf(["tunnels", "create", "--name", name, "--config-source", "cloudflare"], account),
    );
    let saved: Saved = {
      name,
      domain,
      zone: zone.id,
      account,
      environmentId,
      tunnel: tunnel.id,
      record: null,
      enabled: false,
    };
    return yield* Effect.gen(function* () {
      yield* save(saved);
      const hostname = hostnameOf(saved);
      yield* cf(
        [
          "tunnels",
          "config",
          "update",
          tunnel.id,
          "--tunnel-config-ingress",
          yield* encodeJson([
            { hostname, service: "unix:" + socket },
            { service: "http_status:404" },
          ]),
        ],
        account,
      );
      const raw = yield* cf(["tunnels", "token", "get", tunnel.id], account);
      const token = raw.startsWith('"') ? yield* decodeToken(raw) : raw;
      if (!/^[A-Za-z0-9+/=_-]{64,}$/u.test(token))
        return yield* new AccessError({
          message: "Cloudflare returned an invalid connector token.",
        });
      yield* write(tokenPath, token);
      const record = yield* decodeRecord(
        yield* cf(
          [
            "dns",
            "records",
            "create",
            "--zone",
            zone.id,
            "--body",
            yield* encodeJson({
              type: "CNAME",
              name: hostname,
              content: tunnel.id + ".cfargotunnel.com",
              proxied: true,
            }),
          ],
          account,
        ),
      );
      saved = { ...saved, record: record.id };
      yield* save(saved);
      return saved;
    }).pipe(Effect.onError(() => remove(saved).pipe(Effect.ignore)));
  });

  const supervise = Effect.fn("PersonalAccess.supervise")(
    function* (command: ChildProcess.StandardCommand) {
      const child = yield* spawner.spawn(command);
      yield* child.exitCode;
      return yield* new AccessError({ message: "A remote access process stopped." });
    },
    Effect.scoped,
    Effect.retry({ times: 12, schedule: Schedule.spaced("5 seconds") }),
    // A Mac can stay offline for hours. Slow down after a burst, then resume until disabled.
    Effect.catch(() => Effect.sleep("2 minutes")),
    (attempt) => Effect.forever(attempt),
  );

  const run = Effect.fn("PersonalAccess.run")(function* (saved: Saved, port: number) {
    const hostname = hostnameOf(saved);
    const resolved = yield* client.resolve;
    const binary =
      resolved.status === "available"
        ? resolved
        : yield* client.installWithProgress((event) =>
            Effect.sync(() => {
              if (event.type !== "progress") return;
              const stage: PersonalAccessStage =
                event.stage === "downloading"
                  ? "downloading-connector"
                  : event.stage === "verifying"
                    ? "verifying-connector"
                    : "installing-connector";
              state = buildState(state, {
                phase: "starting",
                hostname,
                stage,
                error: null,
              });
            }),
          );
    state = buildState(state, {
      phase: "starting",
      hostname,
      stage: "connecting",
      error: null,
    });
    yield* fs.remove(socket, { force: true });
    yield* origin.listen(socket, hostname, port);
    const childOptions = {
      stdout: "ignore",
      stderr: "ignore",
      detached: false,
      forceKillAfter: "4 seconds",
    } as const;
    const connector = supervise(
      ChildProcess.make(
        process.execPath,
        [
          path.join(__dirname, "backend", "PersonalAccessWorker.cjs"),
          path.join(directory, "connector.lock"),
          binary.executablePath,
          tokenPath,
        ],
        { ...childOptions, stdin: "pipe", env: { ...toolEnv, ELECTRON_RUN_AS_NODE: "1" } },
      ),
    );
    let pruneAfterConnect = RelayClient.isPinnedManagedRelayClient(binary);
    // Probe via Cloudflare DoH first so a brand-new hostname is not negatively cached by local DNS.
    const probe = publicProbe(hostname, saved.environmentId).pipe(
      Effect.catch(() =>
        descriptor("https://" + hostname).pipe(
          Effect.map((d) => d.environmentId === saved.environmentId),
        ),
      ),
      Effect.orElseSucceed(() => false),
    );
    const check = Effect.gen(function* () {
      let everOnline = false;
      let attempts = 0;
      yield* Effect.sleep(INITIAL_PROBE_DELAY);
      while (true) {
        if (!everOnline) {
          state = buildState(state, {
            phase: state.phase === "unreachable" ? "unreachable" : "starting",
            hostname,
            stage: "checking-public-address",
            error: null,
          });
        }
        const valid = yield* probe;
        if (valid) {
          everOnline = true;
          attempts = 0;
          state = buildState(state, {
            phase: "online",
            hostname,
            stage: null,
            error: null,
          });
          if (pruneAfterConnect) {
            pruneAfterConnect = false;
            yield* client.pruneManagedVersions;
          }
          yield* Effect.sleep(ONLINE_PROBE_INTERVAL);
          continue;
        }
        if (everOnline) {
          if (state.phase === "online") {
            yield* Effect.sleep(STARTUP_PROBE_INTERVAL);
            if (yield* probe) {
              yield* Effect.sleep(ONLINE_PROBE_INTERVAL);
              continue;
            }
          }
          state = buildState(state, {
            phase: "unreachable",
            hostname,
            stage: "checking-public-address",
            error: null,
          });
          yield* Effect.sleep(UNREACHABLE_PROBE_INTERVAL);
          continue;
        }
        attempts += 1;
        if (attempts < STARTUP_PROBE_ATTEMPTS) {
          state = buildState(state, {
            phase: "starting",
            hostname,
            stage: "checking-public-address",
            error: null,
          });
          yield* Effect.sleep(STARTUP_PROBE_INTERVAL);
        } else {
          state = buildState(state, {
            phase: "unreachable",
            hostname,
            stage: "checking-public-address",
            error: null,
          });
          yield* Effect.sleep(
            attempts < RECOVERY_PROBE_ATTEMPTS
              ? RECOVERY_PROBE_INTERVAL
              : UNREACHABLE_PROBE_INTERVAL,
          );
        }
      }
    });
    return yield* Effect.raceFirst(
      check,
      Effect.raceFirst(
        supervise(
          ChildProcess.make("/usr/bin/caffeinate", ["-s", "-w", String(process.pid)], {
            ...childOptions,
            stdin: "ignore",
            env: toolEnv,
          }),
        ),
        connector,
      ),
    );
  }, Effect.scoped);

  const stopSetup = Effect.gen(function* () {
    if (setupFiber) yield* Fiber.interrupt(setupFiber);
    setupFiber = undefined;
  });

  const stop = Effect.gen(function* () {
    if (worker) yield* Fiber.interrupt(worker);
    worker = undefined;
    state = buildState(state, { phase: "off", stage: null, error: null });
  });

  const handleWorkerCause = (cause: Cause.Cause<unknown>, fallback: string) => {
    if (Cause.hasInterruptsOnly(cause)) return;
    const squashed = Cause.squash(cause);
    state = buildState(state, {
      phase: "error",
      stage: null,
      error: isAccessError(squashed) ? squashed.message : fallback,
    });
  };

  const start = Effect.fn("PersonalAccess.start")(function* (saved: Saved) {
    if (!(yield* options.allowed))
      return yield* new AccessError({ message: "Remote access is unavailable on this host." });
    const port = yield* options.port;
    const hostname = hostnameOf(saved);
    if (!saved.record || !(yield* fs.exists(tokenPath)))
      return yield* new AccessError({
        message: "Remove the incomplete tunnel and enable remote access again.",
      });
    state = buildState(state, {
      phase: "starting",
      hostname,
      stage: "connecting",
      error: null,
    });
    worker = yield* Effect.gen(function* () {
      const local = yield* descriptor("http://127.0.0.1:" + port).pipe(
        Effect.retry({ schedule: Schedule.spaced("2 seconds"), times: 30 }),
      );
      if (local.environmentId !== saved.environmentId)
        return yield* new AccessError({ message: "This tunnel belongs to another environment." });
      return yield* run(saved, port);
    }).pipe(
      Effect.catchCause((cause) =>
        Effect.sync(() =>
          handleWorkerCause(
            cause,
            "Could not start remote access. Check the local server and cloudflared installation.",
          ),
        ),
      ),
      Effect.forkIn(scope),
    );
  });

  const startProvisionAndRun = Effect.fn("PersonalAccess.startProvisionAndRun")(function* (
    domain: string,
    environmentId: string,
    port: number,
  ) {
    state = buildState(state, {
      phase: "starting",
      hostname: null,
      stage: "provisioning",
      error: null,
    });
    worker = yield* Effect.gen(function* () {
      const created = yield* provision(domain, environmentId);
      const active: Saved = { ...created, enabled: true };
      yield* save(active);
      state = buildState(state, {
        phase: "starting",
        hostname: hostnameOf(active),
        stage: "connecting",
        error: null,
      });
      return yield* run(active, port);
    }).pipe(
      Effect.catchCause((cause) =>
        Effect.sync(() =>
          handleWorkerCause(
            cause,
            "Could not set up remote access. Check your Cloudflare login, domain permissions, and cloudflared installation.",
          ),
        ),
      ),
      Effect.forkIn(scope),
    );
  });

  const startCliInstall = Effect.fn("PersonalAccess.startCliInstall")(function* () {
    const installers = yield* findCliInstallers();
    if (installers.length === 0) {
      const inspected = yield* inspectSetup();
      state = buildState(state, {
        setup: inspected.setup,
        zones: inspected.zones ?? null,
        error:
          "No supported package manager was found. Install the Cloudflare CLI with Homebrew (`brew install cloudflare-cli`) or npm (`npm install -g cf`), then click Check again.",
      });
      return;
    }
    yield* stopSetup;
    state = buildState(state, {
      setup: { cli: "installing", canInstallCli: true, auth: "signed-out" },
      zones: null,
      error: null,
    });
    setupFiber = yield* Effect.gen(function* () {
      yield* fs.makeDirectory(managedCfDir, { recursive: true });
      const managedPackageJson = path.join(managedCfDir, "package.json");
      if (!(yield* fs.exists(managedPackageJson))) {
        yield* write(managedPackageJson, '{"private":true}\n');
      }
      let installed = false;
      for (const installer of installers) {
        const ok = yield* Effect.scoped(
          Effect.gen(function* () {
            const child = yield* spawner.spawn(
              ChildProcess.make(installer.executable, installer.args, {
                cwd: options.homeDirectory,
                stdin: "ignore",
                stdout: "ignore",
                stderr: "ignore",
                forceKillAfter: "5 seconds",
                ...(installer.env ? { env: installer.env, extendEnv: true } : {}),
              }),
            );
            return Number(yield* child.exitCode) === 0;
          }),
        ).pipe(
          Effect.timeout("3 minutes"),
          Effect.orElseSucceed(() => false),
        );
        if (ok && (yield* resolveCf()) !== null) {
          installed = true;
          break;
        }
      }
      const inspected = yield* inspectSetup();
      state = buildState(state, {
        setup: inspected.setup,
        zones: inspected.zones ?? null,
        error: installed
          ? (inspected.error ?? null)
          : "Could not install the Cloudflare CLI automatically. Install it in Terminal with `brew install cloudflare-cli` or `npm install -g cf`, then click Check again.",
      });
    }).pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.void
          : Effect.gen(function* () {
              const inspected = yield* inspectSetup();
              state = buildState(state, {
                setup: inspected.setup,
                zones: inspected.zones ?? null,
                error: "Could not install the Cloudflare CLI automatically.",
              });
            }),
      ),
      Effect.forkIn(scope),
    );
  });

  const startLogin = Effect.fn("PersonalAccess.startLogin")(function* () {
    const resolved = yield* resolveCf();
    const canInstallCli = (yield* findCliInstallers()).length > 0;
    if (!resolved) {
      state = buildState(state, {
        setup: { cli: "missing", canInstallCli, auth: "signed-out" },
        zones: null,
        error: "Install the Cloudflare CLI before signing in.",
      });
      return;
    }
    yield* stopSetup;
    state = buildState(state, {
      setup: {
        cli: "installed",
        cliVersion: resolved.version,
        canInstallCli,
        auth: "signing-in",
      },
      error: null,
    });
    setupFiber = yield* Effect.gen(function* () {
      const exitCode = yield* Effect.scoped(
        Effect.gen(function* () {
          const child = yield* spawner.spawn(
            ChildProcess.make(
              resolved.executablePath,
              ["auth", "create", CF_PROFILE, "--browser", "--device", "--scopes", ...CF_SCOPES],
              {
                cwd: options.homeDirectory,
                env: toolEnv,
                stdin: "ignore",
                forceKillAfter: "2 seconds",
              },
            ),
          );
          let seenUrl: string | undefined;
          let seenCode: string | undefined;
          let buffer = "";
          const watchOutput = child.all.pipe(
            Stream.decodeText(),
            Stream.runForEach((chunk) =>
              Effect.sync(() => {
                buffer = (buffer + chunk).slice(-4096);
                const parsed = parseLoginPrompt(buffer);
                const nextUrl = parsed.loginUrl ?? seenUrl;
                const nextCode = parsed.loginCode ?? seenCode;
                if (nextUrl !== seenUrl || nextCode !== seenCode) {
                  seenUrl = nextUrl;
                  seenCode = nextCode;
                  if (state.setup?.auth === "signing-in") {
                    state = buildState(state, {
                      setup: {
                        ...state.setup,
                        ...(nextUrl ? { loginUrl: nextUrl } : {}),
                        ...(nextCode ? { loginCode: nextCode } : {}),
                      },
                    });
                  }
                }
              }),
            ),
            Effect.ignore,
          );
          const outputFiber = yield* Effect.forkScoped(watchOutput);
          const code = Number(yield* child.exitCode);
          yield* Fiber.join(outputFiber).pipe(Effect.ignore);
          return code;
        }),
      ).pipe(
        Effect.timeout("5 minutes"),
        Effect.orElseSucceed(() => 1),
      );
      const inspected = yield* inspectSetup();
      state = buildState(state, {
        setup: inspected.setup,
        zones: inspected.zones ?? null,
        error:
          exitCode === 0
            ? (inspected.error ?? null)
            : "Cloudflare sign-in did not complete. Try signing in again.",
      });
    }).pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.void
          : Effect.gen(function* () {
              const inspected = yield* inspectSetup();
              state = buildState(state, {
                setup: inspected.setup,
                zones: inspected.zones ?? null,
                error: "Cloudflare sign-in failed. Try signing in again.",
              });
            }),
      ),
      Effect.forkIn(scope),
    );
  });

  const command: PersonalAccess["Service"]["command"] = Effect.fn("PersonalAccess.command")(
    function* (input) {
      if (input.action === "status") return state;
      if (input.action === "preflight") {
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        if (state.setup?.cli === "installing" || state.setup?.auth === "signing-in") {
          return state;
        }
        const inspected = yield* inspectSetup();
        state = buildState(state, {
          ...(state.phase === "error" && !state.hostname ? { phase: "off" as const } : {}),
          setup: inspected.setup,
          zones: inspected.zones ?? null,
          error: inspected.error ?? null,
        });
        return state;
      }
      if (input.action === "install-cli") {
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        yield* startCliInstall();
        return state;
      }
      if (input.action === "login") {
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        yield* startLogin();
        return state;
      }
      if (input.action === "cancel-login") {
        yield* stopSetup;
        const inspected = yield* inspectSetup();
        state = buildState(state, {
          setup: inspected.setup,
          zones: inspected.zones ?? null,
          error: null,
        });
        return state;
      }
      if (input.action === "zones") {
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        const inspected = yield* inspectSetup();
        state = buildState(state, {
          ...(state.phase === "error" && !state.hostname ? { phase: "off" as const } : {}),
          setup: inspected.setup,
          zones: inspected.zones ?? null,
          error: inspected.error ?? null,
        });
        return state;
      }
      if (input.action === "disable" || input.action === "remove") {
        yield* stop;
        const saved = yield* load;
        if (saved) {
          yield* save({ ...saved, enabled: false });
          state = buildState(state, {
            phase: "off",
            hostname: hostnameOf(saved),
            stage: null,
            error: null,
          });
          if (input.action === "remove") {
            yield* remove(saved);
            state = buildState(state, {
              phase: "off",
              hostname: null,
              stage: null,
              error: null,
            });
          }
        }
      } else if (input.action === "enable") {
        const saved = yield* load;
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        const port = yield* options.port;
        const local = yield* descriptor("http://127.0.0.1:" + port);
        if (local.environmentId !== input.environmentId)
          return yield* new AccessError({ message: "Choose this Mac's local environment." });
        if (saved && (saved.domain !== input.zone || saved.environmentId !== input.environmentId)) {
          return yield* new AccessError({
            message: "Remove the existing tunnel before changing hosts.",
          });
        }
        yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
        yield* fs.chmod(directory, 0o700);
        if (new TextEncoder().encode(socket).length >= 104)
          return yield* new AccessError({
            message: "The Acvila home path is too long for a private socket.",
          });
        yield* stop;
        if (saved) {
          const active: Saved = { ...saved, enabled: true };
          yield* start(active);
          yield* save(active).pipe(Effect.onError(() => stop));
        } else {
          yield* startProvisionAndRun(input.zone, input.environmentId, port);
        }
      }
      return state;
    },
    lock.withPermit,
    Effect.catch((cause) =>
      Effect.succeed(
        buildState(state, {
          error: isAccessError(cause)
            ? cause.message
            : "Check your Cloudflare CLI login, permissions and Acvila home.",
        }),
      ),
    ),
  );

  const resume = Effect.gen(function* () {
    const saved = yield* load;
    if (saved) {
      state = buildState(state, { phase: "off", hostname: hostnameOf(saved), stage: null });
      if (saved.enabled) yield* start(saved);
    }
  }).pipe(
    lock.withPermit,
    Effect.catch(() =>
      Effect.sync(() => {
        state = buildState(state, {
          phase: "error",
          stage: null,
          error: "Could not restore remote access.",
        });
      }),
    ),
  );

  const stopAll = Effect.gen(function* () {
    yield* stopSetup;
    yield* stop;
  });

  return PersonalAccess.of({ command, resume, stop: stopAll });
});

export const layer = Layer.effect(
  PersonalAccess,
  Effect.gen(function* () {
    const environment = yield* DesktopEnvironment.DesktopEnvironment;
    const policy = yield* DesktopManagedPolicy.DesktopManagedPolicy;
    const exposure = yield* DesktopServerExposure.DesktopServerExposure;
    return yield* make({
      baseDir: environment.baseDir,
      homeDirectory: environment.homeDirectory,
      port: exposure.backendConfig.pipe(Effect.map((c) => c.port)),
      allowed: policy.read.pipe(
        Effect.map(
          (p) =>
            environment.platform === "darwin" &&
            (p?.document.limits?.clients?.includes("remote") ?? true),
        ),
        Effect.orElseSucceed(() => false),
      ),
    });
  }),
);
