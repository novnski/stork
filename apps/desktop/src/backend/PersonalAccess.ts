import { fetchRemoteEnvironmentDescriptor } from "@novnski/client-runtime/environment";
import type { PersonalAccessCommand, PersonalAccessState } from "@novnski/contracts/ipc";
import { writeFileStringAtomically } from "@novnski/shared/atomicWrite";
import * as RelayClient from "@novnski/shared/relayClient";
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
    Answer: Schema.Array(Schema.Struct({ type: Schema.Number, data: Schema.String })),
  }),
);
const decodeSaved = Schema.decodeUnknownEffect(Schema.fromJsonString(Saved));
const decodeZones = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Zone)));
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

export class PersonalAccess extends Context.Service<
  PersonalAccess,
  {
    readonly command: (input: PersonalAccessCommand) => Effect.Effect<PersonalAccessState>;
    readonly resume: Effect.Effect<void>;
    readonly stop: Effect.Effect<void>;
  }
>()("@novnski/desktop/backend/PersonalAccess") {}

const make = Effect.fn("PersonalAccess.make")(function* (options: {
  baseDir: string;
  homeDirectory: string;
  allowed: Effect.Effect<boolean>;
  port: Effect.Effect<number>;
}) {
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
  const file = path.join(directory, "tunnel.json");
  const tokenPath = path.join(directory, "connector.token");
  const socket = path.join(directory, "origin.sock");
  const localCf = path.join(options.homeDirectory, ".local", "bin", "cf");
  const lock = yield* Semaphore.make(1);
  let worker: Fiber.Fiber<void> | undefined;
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

  const cf = Effect.fn("PersonalAccess.cloudflare")(
    function* (args: string[], account?: string) {
      const executable = (yield* fs.exists(localCf)) ? localCf : "cf";
      const command = ChildProcess.make(executable, args, {
        cwd: options.homeDirectory,
        forceKillAfter: "2 seconds",
        stdin: "ignore",
        stderr: "ignore",
        ...(account ? { env: { CLOUDFLARE_ACCOUNT_ID: account }, extendEnv: true } : {}),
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

  const zones = cf(["zones", "list"]).pipe(
    Effect.flatMap(decodeZones),
    Effect.map((rows) => rows.filter((z) => z.status === "active")),
  );
  const descriptor = (url: string) =>
    fetchRemoteEnvironmentDescriptor({ httpBaseUrl: url }).pipe(
      Effect.provideService(HttpClient.HttpClient, http),
      Effect.timeout("6 seconds"),
    );

  const publicProbe = Effect.fn("PersonalAccess.publicProbe")(function* (
    hostname: string,
    id: string,
  ) {
    const response = yield* http.execute(
      HttpClientRequest.get("https://cloudflare-dns.com/dns-query", {
        urlParams: { name: hostname, type: "A" },
        headers: { accept: "application/dns-json" },
      }),
    );
    const addresses = yield* dnsResponse(response);
    const address = addresses.Answer.find((answer) => answer.type === 1);
    return address ? yield* Origin.probe(hostname, address.data, id) : false;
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
    function* (binary: string, args: string[]) {
      const child = yield* spawner.spawn(
        ChildProcess.make(binary, args, {
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore",
          detached: false,
          forceKillAfter: "2 seconds",
        }),
      );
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
    const binary = resolved.status === "available" ? resolved : yield* client.install;
    yield* fs.remove(socket, { force: true });
    yield* Origin.listen(socket, hostname, port);
    const connector = supervise(binary.executablePath, [
      "tunnel",
      "--no-autoupdate",
      "run",
      "--token-file",
      tokenPath,
    ]);
    let pruneAfterConnect = RelayClient.isPinnedManagedRelayClient(binary);
    const check = Effect.forever(
      Effect.gen(function* () {
        const valid = yield* descriptor("https://" + hostname).pipe(
          Effect.map((d) => d.environmentId === saved.environmentId),
          Effect.catch(() => publicProbe(hostname, saved.environmentId)),
          Effect.orElseSucceed(() => false),
        );
        state = { hostname, phase: valid ? "online" : "unreachable" };
        if (valid && pruneAfterConnect) {
          pruneAfterConnect = false;
          yield* client.pruneManagedVersions;
        }
        yield* Effect.sleep(valid ? "2 minutes" : "15 seconds");
      }),
    );
    return yield* Effect.raceFirst(
      check,
      Effect.raceFirst(
        supervise("/usr/bin/caffeinate", ["-s", "-w", String(process.pid)]),
        connector,
      ),
    );
  }, Effect.scoped);

  const stop = Effect.gen(function* () {
    if (worker) yield* Fiber.interrupt(worker);
    worker = undefined;
    state = { phase: "off" };
  });

  const start = Effect.fn("PersonalAccess.start")(function* (saved: Saved) {
    if (!(yield* options.allowed))
      return yield* new AccessError({ message: "Remote access is unavailable on this host." });
    const port = yield* options.port;
    const hostname = hostnameOf(saved);
    if (!saved.record || !(yield* fs.exists(tokenPath)))
      return yield* new AccessError({
        message: "Remove the incomplete tunnel and enable remote access again.",
      });
    state = { phase: "starting", hostname };
    worker = yield* Effect.gen(function* () {
      const local = yield* descriptor("http://127.0.0.1:" + port).pipe(
        Effect.retry({ schedule: Schedule.spaced("2 seconds"), times: 30 }),
      );
      if (local.environmentId !== saved.environmentId)
        return yield* new AccessError({ message: "This tunnel belongs to another environment." });
      return yield* run(saved, port);
    }).pipe(
      Effect.catchCause(() =>
        Effect.sync(() => {
          state = {
            phase: "error",
            hostname,
            error:
              "Could not start remote access. Check the local server and cloudflared installation.",
          };
        }),
      ),
      Effect.forkIn(scope),
    );
  });

  const command: PersonalAccess["Service"]["command"] = Effect.fn("PersonalAccess.command")(
    function* (input) {
      if (input.action === "status") return state;
      if (input.action === "zones") {
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        return { ...state, zones: (yield* zones).map((z) => z.name) };
      }
      if (input.action === "disable" || input.action === "remove") {
        yield* stop;
        const saved = yield* load;
        if (saved) {
          yield* save({ ...saved, enabled: false });
          state = { phase: "off", hostname: hostnameOf(saved) };
          if (input.action === "remove") {
            yield* remove(saved);
            state = { phase: "off" };
          }
        }
      } else if (input.action === "enable") {
        const saved = yield* load;
        if (!(yield* options.allowed))
          return yield* new AccessError({ message: "Remote access is unavailable on this host." });
        const local = yield* descriptor("http://127.0.0.1:" + (yield* options.port));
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
        const active = {
          ...(saved ?? (yield* provision(input.zone, input.environmentId))),
          enabled: true,
        };
        yield* stop;
        yield* save(active);
        yield* start(active);
      }
      return state;
    },
    lock.withPermit,
    Effect.catch((cause) =>
      Effect.succeed({
        ...state,
        error: isAccessError(cause)
          ? cause.message
          : "Check your cf login, Cloudflare permissions and Acvila home.",
      }),
    ),
  );

  const resume = Effect.gen(function* () {
    const saved = yield* load;
    if (saved) {
      state = { phase: "off", hostname: hostnameOf(saved) };
      if (saved.enabled) yield* start(saved);
    }
  }).pipe(
    lock.withPermit,
    Effect.catch(() =>
      Effect.sync(() => {
        state = { phase: "error", error: "Could not restore remote access." };
      }),
    ),
  );
  return PersonalAccess.of({ command, resume, stop });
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
