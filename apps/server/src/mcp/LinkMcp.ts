import {
  LINK_MCP_SERVER_NAME,
  type LinkMcpAuthRefreshResult,
  type LinkMcpAuthState,
  type LinkMcpConnection,
  LinkMcpError,
  type LinkMcpInstallSource,
  type LinkMcpStatus,
} from "@novnski/contracts/linkMcp";
import { isManagedSettingPath } from "@novnski/contracts/managedPolicy";
import type { McpServerConfig } from "@novnski/contracts/agentTools";
import * as HostProcess from "@novnski/shared/HostProcess";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import * as Semaphore from "effect/Semaphore";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as ServerConfig from "../config.ts";
import * as ProcessRunner from "../processRunner.ts";
import * as ServerSettings from "../serverSettings.ts";

const LINK_RELEASES_BASE_URL = "https://github.com/novnski/link/releases/latest/download";
const LINK_NPM_PACKAGE = "@novnski/link";

const PROBE_TIMEOUT = Duration.seconds(8);
const ACTION_TIMEOUT = Duration.seconds(25);
const DOWNLOAD_TIMEOUT = Duration.minutes(2);
const NPM_INSTALL_TIMEOUT = Duration.minutes(5);
const MAX_CLI_OUTPUT_BYTES = 1_048_576;

interface LinkReleaseAsset {
  readonly archiveName: string;
  readonly extractDirPrefix: string;
  readonly binaryName: string;
  readonly npmPlatformDir: string;
  readonly archiveKind: "tar.gz" | "zip";
}

function resolveLinkReleaseAsset(platform: string, arch: string): LinkReleaseAsset | undefined {
  if (platform === "darwin" && arch === "arm64") {
    return {
      archiveName: "link-aarch64-apple-darwin.tar.gz",
      extractDirPrefix: "link-aarch64-apple-darwin",
      binaryName: "mlink",
      npmPlatformDir: "darwin-arm64",
      archiveKind: "tar.gz",
    };
  }
  if (platform === "darwin" && arch === "x64") {
    return {
      archiveName: "link-x86_64-apple-darwin.tar.gz",
      extractDirPrefix: "link-x86_64-apple-darwin",
      binaryName: "mlink",
      npmPlatformDir: "darwin-x64",
      archiveKind: "tar.gz",
    };
  }
  if (platform === "linux" && arch === "arm64") {
    return {
      archiveName: "link-aarch64-unknown-linux-gnu.tar.gz",
      extractDirPrefix: "link-aarch64-unknown-linux-gnu",
      binaryName: "mlink",
      npmPlatformDir: "linux-arm64",
      archiveKind: "tar.gz",
    };
  }
  if (platform === "linux" && arch === "x64") {
    return {
      archiveName: "link-x86_64-unknown-linux-gnu.tar.gz",
      extractDirPrefix: "link-x86_64-unknown-linux-gnu",
      binaryName: "mlink",
      npmPlatformDir: "linux-x64",
      archiveKind: "tar.gz",
    };
  }
  if (platform === "win32" && arch === "x64") {
    return {
      archiveName: "link-x86_64-pc-windows-msvc.zip",
      extractDirPrefix: "link-x86_64-pc-windows-msvc",
      binaryName: "mlink.exe",
      npmPlatformDir: "win32-x64",
      archiveKind: "zip",
    };
  }
  return undefined;
}

export function parseSha256Sums(text: string, assetName: string): string | undefined {
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (line.length === 0) continue;
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/u.exec(line);
    if (match?.[2]?.trim() === assetName) {
      return match[1]!.toLowerCase();
    }
  }
  return undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;

const asNonNegativeInt = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;

function parseJsonObject(text: string): Record<string, unknown> | undefined {
  const trimmed = text.trim();
  if (trimmed.length === 0) return undefined;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function parseLinkVersionOutput(text: string): string | undefined {
  const match = /\b(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/u.exec(text.trim());
  return match?.[1];
}

function parseLinkServiceStatus(text: string): {
  readonly running: boolean;
  readonly manager?: string;
  readonly url?: string;
  readonly version?: string;
} {
  const parsed = parseJsonObject(text);
  if (parsed === undefined) return { running: false };
  const running = parsed.status === "running";
  const manager = asString(parsed.manager);
  const url = asString(parsed.url);
  const health = isRecord(parsed.health) ? parsed.health : undefined;
  const version = asString(health?.version);
  return {
    running,
    ...(manager === undefined ? {} : { manager }),
    ...(url === undefined ? {} : { url }),
    ...(version === undefined ? {} : { version }),
  };
}

interface ParsedLinkStatus {
  readonly version?: string;
  readonly dataDir?: string;
  readonly appsCount: number;
  readonly toolsCount: number;
  readonly pendingApprovals: number;
}

const EMPTY_LINK_STATUS: ParsedLinkStatus = {
  appsCount: 0,
  toolsCount: 0,
  pendingApprovals: 0,
};

function parseLinkStatusOutput(text: string): ParsedLinkStatus {
  const parsed = parseJsonObject(text);
  if (parsed === undefined) {
    return EMPTY_LINK_STATUS;
  }
  const version = asString(parsed.version);
  const dataDir = asString(parsed.dataDir);
  return {
    ...(version === undefined ? {} : { version }),
    ...(dataDir === undefined ? {} : { dataDir }),
    appsCount: asNonNegativeInt(parsed.appsCount),
    toolsCount: asNonNegativeInt(parsed.toolsCount),
    pendingApprovals: asNonNegativeInt(parsed.pendingApprovals),
  };
}

function normalizeAuthState(raw: unknown): LinkMcpAuthState {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (value === "connected" || value === "ready" || value === "valid") return "connected";
  if (value === "expired") return "expired";
  if (value === "unavailable") return "unavailable";
  if (value === "pending" || value === "pending_browser" || value === "authorizing") {
    return "pending";
  }
  return "unknown";
}

function cleanConnectionLabel(label: string): string {
  return label.endsWith(" · Unscoped") ? label.slice(0, -" · Unscoped".length) : label;
}

export function parseLinkConnectionsOutput(text: string): ReadonlyArray<LinkMcpConnection> {
  const parsed = parseJsonObject(text);
  if (parsed === undefined) return [];
  const rawList = Array.isArray(parsed.connections)
    ? parsed.connections
    : isRecord(parsed.execution) && Array.isArray(parsed.execution.value)
      ? parsed.execution.value
      : [];
  const connections: Array<LinkMcpConnection> = [];
  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const address = asString(item.address);
    const integration = asString(item.integration) ?? address;
    const rawLabel = asString(item.label) ?? integration;
    if (address === undefined || integration === undefined || rawLabel === undefined) continue;
    const label = cleanConnectionLabel(rawLabel);
    const auth = isRecord(item.auth) ? item.auth : undefined;
    const capabilities = isRecord(item.capabilities) ? item.capabilities : undefined;
    const host = asString(item.host);
    const scope = asString(item.scope);
    const authMethod = asString(auth?.method);
    const expiresAt = asString(auth?.expiresAt);
    const lastRefreshedAt = asString(item.lastRefreshedAt) ?? asString(auth?.lastRefreshedAt);
    connections.push({
      address,
      integration,
      label,
      name: asString(item.name) ?? "default",
      owner: asString(item.owner) ?? "user",
      transport: asString(item.transport) ?? "unknown",
      ...(host === undefined ? {} : { host }),
      ...(scope === undefined ? {} : { scope }),
      toolCount: asNonNegativeInt(item.toolCount ?? item.tools),
      authState: normalizeAuthState(auth?.state),
      ...(authMethod === undefined ? {} : { authMethod }),
      canRefreshAuth: auth?.canRefresh === true || capabilities?.auth === true,
      canRefreshCatalog: capabilities?.refresh !== false,
      ...(expiresAt === undefined ? {} : { expiresAt }),
      ...(lastRefreshedAt === undefined ? {} : { lastRefreshedAt }),
    });
  }
  return connections.toSorted((left, right) => left.label.localeCompare(right.label));
}

function validateHttpUrl(raw: unknown): string | undefined {
  const value = asString(raw);
  if (value === undefined) return undefined;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? value : undefined;
  } catch {
    return undefined;
  }
}

export function parseLinkAuthRefreshOutput(text: string): {
  readonly authUrl?: string;
  readonly refreshed: boolean;
} {
  const parsed = parseJsonObject(text);
  if (parsed === undefined || !Array.isArray(parsed.connections)) {
    return { refreshed: false };
  }
  const first = parsed.connections[0];
  if (!isRecord(first)) return { refreshed: false };
  const authUrl = validateHttpUrl(first.authUrl);
  const state = normalizeAuthState(first.state);
  return {
    ...(authUrl === undefined ? {} : { authUrl }),
    refreshed: authUrl === undefined && state === "connected",
  };
}

const isCommandNotFound = (error: ProcessRunner.ProcessRunError) =>
  error._tag === "ProcessSpawnError" &&
  error.cause instanceof PlatformError.PlatformError &&
  error.cause.reason._tag === "NotFound";

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export class LinkMcp extends Context.Service<
  LinkMcp,
  {
    readonly status: Effect.Effect<LinkMcpStatus, LinkMcpError>;
    readonly autoConfigureIfDetected: Effect.Effect<boolean>;
    readonly install: (input?: {
      readonly enableInAcvila?: boolean | undefined;
    }) => Effect.Effect<LinkMcpStatus, LinkMcpError>;
    readonly startService: Effect.Effect<LinkMcpStatus, LinkMcpError>;
    readonly setEnabled: (enabled: boolean) => Effect.Effect<LinkMcpStatus, LinkMcpError>;
    readonly refreshConnection: (address: string) => Effect.Effect<LinkMcpStatus, LinkMcpError>;
    readonly refreshAuth: (
      address: string,
    ) => Effect.Effect<LinkMcpAuthRefreshResult, LinkMcpError>;
  }
>()("acvila/mcp/LinkMcp") {}

interface ResolvedLinkBinary {
  readonly path: string;
  readonly source: LinkMcpInstallSource;
}

const make = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const config = yield* ServerConfig.ServerConfig;
  const runner = yield* ProcessRunner.ProcessRunner;
  const http = yield* HttpClient.HttpClient;
  const serverSettings = yield* ServerSettings.ServerSettingsService;

  const installLock = Semaphore.makeUnsafe(1);
  const autoSetupLock = Semaphore.makeUnsafe(1);

  const managedRootDir = path.join(config.stateDir, "tools", "link");
  const managedSentinelPath = path.join(managedRootDir, ".install-complete");
  const managedBinaryPathFor = (platform: NodeJS.Platform) =>
    path.join(managedRootDir, "bin", platform === "win32" ? "mlink.exe" : "mlink");

  const defaultDataDir = Effect.fnUntraced(function* () {
    const home = yield* HostProcess.HomeDirectory;
    const env = yield* HostProcess.Environment;
    const override = env.LINK_DATA_DIR?.trim();
    return override && override.length > 0 ? override : path.join(home, ".link");
  });

  const tildePath = Effect.fnUntraced(function* (file: string) {
    const home = yield* HostProcess.HomeDirectory;
    return file === home || file.startsWith(`${home}/`) ? `~${file.slice(home.length)}` : file;
  });

  const isExecutableFile = Effect.fnUntraced(function* (candidate: string) {
    const stat = yield* fs.stat(candidate).pipe(Effect.option);
    return Option.isSome(stat) && stat.value.type === "File";
  });

  const systemCandidates = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>> {
    const home = yield* HostProcess.HomeDirectory;
    const platform = yield* HostProcess.Platform;
    const env = yield* HostProcess.Environment;
    const binaryName = platform === "win32" ? "mlink.exe" : "mlink";
    const pathSep = platform === "win32" ? ";" : ":";
    const pathEntries = (env.PATH ?? env.Path ?? "")
      .split(pathSep)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0)
      .map((dir) => path.join(dir, binaryName));
    const extras =
      platform === "win32"
        ? [
            path.join(home, ".local", "bin", binaryName),
            path.join(home, ".cargo", "bin", binaryName),
          ]
        : [
            path.join(home, ".local", "bin", binaryName),
            "/opt/homebrew/opt/link/bin/mlink",
            "/opt/homebrew/bin/mlink",
            "/usr/local/opt/link/bin/mlink",
            "/usr/local/bin/mlink",
            path.join(home, ".cargo", "bin", binaryName),
          ];
    return [...new Set([...pathEntries, ...extras])];
  });

  const resolveBinary = Effect.fn("LinkMcp.resolveBinary")(function* (): Effect.fn.Return<
    ResolvedLinkBinary | undefined
  > {
    const platform = yield* HostProcess.Platform;
    const managedBinaryPath = managedBinaryPathFor(platform);
    for (const candidate of yield* systemCandidates()) {
      if (yield* isExecutableFile(candidate)) {
        return { path: candidate, source: "system" };
      }
    }
    const [exists, sentinel] = yield* Effect.all([
      isExecutableFile(managedBinaryPath),
      fs.exists(managedSentinelPath).pipe(Effect.orElseSucceed(() => false)),
    ]);
    if (exists && sentinel) {
      return { path: managedBinaryPath, source: "managed" };
    }
    return undefined;
  });

  const runMlink = Effect.fn("LinkMcp.runMlink")(function* (
    binaryPath: string,
    args: ReadonlyArray<string>,
    timeout: Duration.Input,
  ) {
    return yield* runner.run({
      command: binaryPath,
      args,
      timeout,
      maxOutputBytes: MAX_CLI_OUTPUT_BYTES,
      outputMode: "truncate",
      timeoutBehavior: "timedOutResult",
    });
  });

  const linkPolicyLocked = (): boolean =>
    isManagedSettingPath(serverSettings.managedPolicy, "mcpServers") ||
    isManagedSettingPath(serverSettings.managedPolicy, `mcpServers.${LINK_MCP_SERVER_NAME}`);

  const registerLinkInSettings = Effect.fn("LinkMcp.registerLinkInSettings")(function* (
    binaryPath: string,
    enabled: boolean,
  ) {
    if (linkPolicyLocked()) {
      return yield* new LinkMcpError({ operation: "enable", reason: "settings_locked" });
    }
    const current = yield* serverSettings.getSettings.pipe(
      Effect.mapError(
        (cause) => new LinkMcpError({ operation: "enable", reason: "command_failed", cause }),
      ),
    );
    const existing = current.mcpServers[LINK_MCP_SERVER_NAME];
    if (!enabled) {
      yield* serverSettings
        .updateSettings({
          ...(existing === undefined
            ? {}
            : {
                mcpServers: {
                  [LINK_MCP_SERVER_NAME]: { ...existing, enabled: false },
                },
              }),
          linkAutoSetupDismissed: true,
        })
        .pipe(
          Effect.mapError(
            (cause) => new LinkMcpError({ operation: "enable", reason: "command_failed", cause }),
          ),
        );
      return;
    }
    const nextConfig: McpServerConfig =
      existing === undefined
        ? {
            enabled: true,
            transport: {
              type: "stdio",
              command: binaryPath,
              args: ["mcp"],
              env: [],
            },
          }
        : { ...existing, enabled: true };
    yield* serverSettings
      .updateSettings({
        mcpServers: { [LINK_MCP_SERVER_NAME]: nextConfig },
        linkAutoSetupDismissed: false,
      })
      .pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "enable", reason: "command_failed", cause }),
        ),
      );
  });

  const autoConfigureIfDetected = Effect.fn("LinkMcp.autoConfigureIfDetected")(
    function* (): Effect.fn.Return<boolean> {
      if (linkPolicyLocked()) return false;
      const current = yield* serverSettings.getSettings.pipe(Effect.option);
      if (Option.isNone(current)) return false;
      if (
        current.value.linkAutoSetupDismissed ||
        Object.hasOwn(current.value.mcpServers, LINK_MCP_SERVER_NAME)
      ) {
        return false;
      }
      const binary = yield* resolveBinary();
      if (binary === undefined) return false;
      const saved = yield* registerLinkInSettings(binary.path, true).pipe(
        Effect.as(true),
        Effect.orElseSucceed(() => false),
      );
      return saved;
    },
    autoSetupLock.withPermits(1),
  );

  const readStatus = Effect.fn("LinkMcp.readStatus")(function* (options?: {
    readonly autoConfigure?: boolean;
  }): Effect.fn.Return<LinkMcpStatus, LinkMcpError> {
    if (options?.autoConfigure === true) {
      yield* autoConfigureIfDetected();
    }
    const current = yield* serverSettings.getSettings.pipe(
      Effect.mapError(
        (cause) => new LinkMcpError({ operation: "status", reason: "command_failed", cause }),
      ),
    );
    const linkEntry = current.mcpServers[LINK_MCP_SERVER_NAME];
    const configuredInAcvila = linkEntry !== undefined;
    const enabledInAcvila = linkEntry?.enabled === true;
    const autoSetupDismissed = current.linkAutoSetupDismissed;

    const binary = yield* resolveBinary();
    if (binary === undefined) {
      return {
        installed: false,
        daemonStatus: "stopped",
        enabledInAcvila,
        configuredInAcvila,
        autoSetupDismissed,
        appsCount: 0,
        toolsCount: 0,
        pendingApprovals: 0,
        connections: [],
      };
    }

    const [versionResult, serviceResult] = yield* Effect.all(
      [
        runMlink(binary.path, ["--version"], PROBE_TIMEOUT).pipe(Effect.option),
        runMlink(binary.path, ["service", "status"], PROBE_TIMEOUT).pipe(Effect.option),
      ],
      { concurrency: 2 },
    );

    const parsedService =
      Option.isSome(serviceResult) && !serviceResult.value.timedOut
        ? parseLinkServiceStatus(serviceResult.value.stdout)
        : { running: false };
    const cliVersion =
      Option.isSome(versionResult) &&
      !versionResult.value.timedOut &&
      versionResult.value.code === 0
        ? parseLinkVersionOutput(versionResult.value.stdout)
        : undefined;

    if (parsedService.running) {
      const [statusResult, connectionsResult] = yield* Effect.all(
        [
          runMlink(binary.path, ["status"], PROBE_TIMEOUT).pipe(Effect.option),
          runMlink(binary.path, ["connections"], PROBE_TIMEOUT).pipe(Effect.option),
        ],
        { concurrency: 2 },
      );
      const parsedStatus =
        Option.isSome(statusResult) && !statusResult.value.timedOut && statusResult.value.code === 0
          ? parseLinkStatusOutput(statusResult.value.stdout)
          : { appsCount: 0, toolsCount: 0, pendingApprovals: 0 };
      const connectionsOk =
        Option.isSome(connectionsResult) &&
        !connectionsResult.value.timedOut &&
        connectionsResult.value.code === 0;
      const connections = connectionsOk
        ? parseLinkConnectionsOutput(connectionsResult.value.stdout)
        : [];
      const version = parsedStatus.version ?? parsedService.version ?? cliVersion;
      const dataDir = yield* tildePath(parsedStatus.dataDir ?? (yield* defaultDataDir()));
      return {
        installed: true,
        installSource: binary.source,
        binaryPath: binary.path,
        ...(version === undefined ? {} : { version }),
        dataDir,
        daemonStatus: "running",
        ...(parsedService.manager === undefined ? {} : { daemonManager: parsedService.manager }),
        ...(parsedService.url === undefined ? {} : { daemonUrl: parsedService.url }),
        enabledInAcvila,
        configuredInAcvila,
        autoSetupDismissed,
        appsCount: parsedStatus.appsCount,
        toolsCount: parsedStatus.toolsCount,
        pendingApprovals: parsedStatus.pendingApprovals,
        connections,
        ...(connectionsOk ? {} : { inspectError: "Could not read Link connections." }),
      };
    }

    // Daemon is stopped: only probe standalone status if a Link database already exists,
    // so checking status never creates `~/.link` unexpectedly on a fresh machine.
    const dataDir = yield* defaultDataDir();
    const hasExistingDb = yield* fs
      .exists(path.join(dataDir, "link.db"))
      .pipe(Effect.orElseSucceed(() => false));
    const standaloneStatus: ParsedLinkStatus = hasExistingDb
      ? yield* runMlink(binary.path, ["--standalone", "status"], PROBE_TIMEOUT).pipe(
          Effect.map((result) =>
            !result.timedOut && result.code === 0
              ? parseLinkStatusOutput(result.stdout)
              : EMPTY_LINK_STATUS,
          ),
          Effect.orElseSucceed(() => EMPTY_LINK_STATUS),
        )
      : EMPTY_LINK_STATUS;
    const version = standaloneStatus.version ?? cliVersion;
    const displayDataDir = yield* tildePath(standaloneStatus.dataDir ?? dataDir);
    return {
      installed: true,
      installSource: binary.source,
      binaryPath: binary.path,
      ...(version === undefined ? {} : { version }),
      dataDir: displayDataDir,
      daemonStatus: "stopped",
      ...(parsedService.manager === undefined ? {} : { daemonManager: parsedService.manager }),
      enabledInAcvila,
      configuredInAcvila,
      autoSetupDismissed,
      appsCount: standaloneStatus.appsCount,
      toolsCount: standaloneStatus.toolsCount,
      pendingApprovals: standaloneStatus.pendingApprovals,
      connections: [],
    };
  });

  const startDaemonBestEffort = Effect.fn("LinkMcp.startDaemonBestEffort")(function* (
    binaryPath: string,
  ) {
    const platform = yield* HostProcess.Platform;
    const check = yield* runMlink(binaryPath, ["service", "status"], PROBE_TIMEOUT).pipe(
      Effect.option,
    );
    if (Option.isSome(check) && parseLinkServiceStatus(check.value.stdout).running) {
      return true;
    }
    if (platform === "darwin") {
      const installed = yield* runMlink(binaryPath, ["service", "install"], ACTION_TIMEOUT).pipe(
        Effect.option,
      );
      if (Option.isSome(installed) && !installed.value.timedOut && installed.value.code === 0) {
        return true;
      }
    }
    const started = yield* runMlink(binaryPath, ["service", "start"], ACTION_TIMEOUT).pipe(
      Effect.option,
    );
    return Option.isSome(started) && !started.value.timedOut && started.value.code === 0;
  });

  const downloadFromGithubRelease = Effect.fn("LinkMcp.downloadFromGithubRelease")(function* (
    asset: LinkReleaseAsset,
    stagingDir: string,
  ) {
    const sumsResponse = yield* http
      .execute(HttpClientRequest.get(`${LINK_RELEASES_BASE_URL}/SHA256SUMS`))
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((response) => response.text),
        Effect.timeout(DOWNLOAD_TIMEOUT),
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "download_failed", cause }),
        ),
      );
    const expectedHash = parseSha256Sums(sumsResponse, asset.archiveName);
    if (expectedHash === undefined) {
      return yield* new LinkMcpError({ operation: "install", reason: "download_failed" });
    }
    const archiveBytes = yield* http
      .execute(HttpClientRequest.get(`${LINK_RELEASES_BASE_URL}/${asset.archiveName}`))
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((response) => response.arrayBuffer),
        Effect.map((buffer) => new Uint8Array(buffer)),
        Effect.timeout(DOWNLOAD_TIMEOUT),
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "download_failed", cause }),
        ),
      );
    const actualHash = yield* Effect.tryPromise({
      try: () => sha256Hex(archiveBytes),
      catch: (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
    });
    if (actualHash !== expectedHash) {
      return yield* new LinkMcpError({ operation: "install", reason: "checksum_mismatch" });
    }
    const archivePath = path.join(stagingDir, asset.archiveName);
    const extractDir = path.join(stagingDir, "extract");
    yield* fs
      .makeDirectory(extractDir, { recursive: true })
      .pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
        ),
      );
    yield* fs
      .writeFile(archivePath, archiveBytes)
      .pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
        ),
      );

    const extractResult =
      asset.archiveKind === "tar.gz"
        ? yield* runner
            .run({
              command: "tar",
              args: ["-xzf", archivePath, "-C", extractDir],
              timeout: ACTION_TIMEOUT,
            })
            .pipe(
              Effect.mapError(
                (cause) =>
                  new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
              ),
            )
        : yield* runner
            .run({
              command: "tar",
              args: ["-xf", archivePath, "-C", extractDir],
              timeout: ACTION_TIMEOUT,
            })
            .pipe(
              Effect.catch(() =>
                runner.run({
                  command: "powershell",
                  args: [
                    "-NoProfile",
                    "-Command",
                    `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
                  ],
                  timeout: ACTION_TIMEOUT,
                }),
              ),
              Effect.mapError(
                (cause) =>
                  new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
              ),
            );
    if (extractResult.timedOut || extractResult.code !== 0) {
      return yield* new LinkMcpError({ operation: "install", reason: "install_failed" });
    }
    const nested = path.join(extractDir, asset.extractDirPrefix, asset.binaryName);
    const root = path.join(extractDir, asset.binaryName);
    if (yield* isExecutableFile(nested)) return nested;
    if (yield* isExecutableFile(root)) return root;
    return yield* new LinkMcpError({ operation: "install", reason: "install_failed" });
  });

  const downloadFromNpmFallback = Effect.fn("LinkMcp.downloadFromNpmFallback")(function* (
    asset: LinkReleaseAsset,
    stagingDir: string,
  ) {
    const npmPrefix = path.join(stagingDir, "npm");
    yield* fs
      .makeDirectory(npmPrefix, { recursive: true })
      .pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
        ),
      );
    const installArgs = [
      "install",
      "--prefix",
      npmPrefix,
      "--no-fund",
      "--no-audit",
      `${LINK_NPM_PACKAGE}@latest`,
    ];
    const result = yield* runner
      .run({ command: "npm", args: installArgs, timeout: NPM_INSTALL_TIMEOUT })
      .pipe(
        Effect.catchTags({
          ProcessSpawnError: (error) =>
            isCommandNotFound(error)
              ? runner.run({
                  command: "pnpm",
                  args: ["--package=npm@11", "dlx", "npm", ...installArgs],
                  timeout: NPM_INSTALL_TIMEOUT,
                })
              : Effect.fail(error),
        }),
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "download_failed", cause }),
        ),
      );
    if (result.timedOut || result.code !== 0) {
      return yield* new LinkMcpError({ operation: "install", reason: "download_failed" });
    }
    const extracted = path.join(
      npmPrefix,
      "node_modules",
      "@novnski",
      "link",
      "native",
      asset.npmPlatformDir,
      asset.binaryName,
    );
    if (yield* isExecutableFile(extracted)) return extracted;
    return yield* new LinkMcpError({ operation: "install", reason: "install_failed" });
  });

  const installManagedBinary = Effect.fn("LinkMcp.installManagedBinary")(function* () {
    const platform = yield* HostProcess.Platform;
    const arch = yield* HostProcess.Architecture;
    const managedBinaryPath = managedBinaryPathFor(platform);
    const asset = resolveLinkReleaseAsset(platform, arch);
    if (asset === undefined) {
      return yield* new LinkMcpError({ operation: "install", reason: "unsupported_platform" });
    }
    const binDir = path.dirname(managedBinaryPath);
    yield* fs
      .makeDirectory(binDir, { recursive: true })
      .pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
        ),
      );
    const stagingDir = yield* fs
      .makeTempDirectory({ directory: managedRootDir, prefix: ".staging-" })
      .pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
        ),
      );

    return yield* Effect.gen(function* () {
      const stagedBinary = yield* downloadFromGithubRelease(asset, stagingDir).pipe(
        // Checksum mismatch must fail closed and never silently fall back.
        Effect.catchIf(
          (error) => error.reason !== "checksum_mismatch",
          () => downloadFromNpmFallback(asset, stagingDir),
        ),
      );
      if (platform !== "win32") {
        yield* fs
          .chmod(stagedBinary, 0o755)
          .pipe(
            Effect.mapError(
              (cause) =>
                new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
            ),
          );
      }
      const verify = yield* runMlink(stagedBinary, ["--version"], PROBE_TIMEOUT).pipe(
        Effect.mapError(
          (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
        ),
      );
      if (verify.timedOut || verify.code !== 0) {
        return yield* new LinkMcpError({ operation: "install", reason: "install_failed" });
      }
      yield* fs
        .remove(managedBinaryPath, { force: true })
        .pipe(
          Effect.mapError(
            (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
          ),
        );
      yield* fs
        .rename(stagedBinary, managedBinaryPath)
        .pipe(
          Effect.mapError(
            (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
          ),
        );
      const installedVersion = parseLinkVersionOutput(verify.stdout) ?? "installed";
      yield* fs
        .writeFileString(managedSentinelPath, installedVersion)
        .pipe(
          Effect.mapError(
            (cause) => new LinkMcpError({ operation: "install", reason: "install_failed", cause }),
          ),
        );
      return managedBinaryPath;
    }).pipe(
      Effect.ensuring(fs.remove(stagingDir, { recursive: true, force: true }).pipe(Effect.ignore)),
    );
  });

  const install = Effect.fn("LinkMcp.install")(function* (input?: {
    readonly enableInAcvila?: boolean | undefined;
  }) {
    const existing = yield* resolveBinary();
    const binaryPath = existing?.path ?? (yield* installManagedBinary());
    yield* startDaemonBestEffort(binaryPath);
    if (input?.enableInAcvila !== false) {
      yield* registerLinkInSettings(binaryPath, true);
    }
    return yield* readStatus();
  }, installLock.withPermits(1));

  const startService = Effect.fn("LinkMcp.startService")(function* () {
    const binary = yield* resolveBinary();
    if (binary === undefined) {
      return yield* new LinkMcpError({ operation: "service_start", reason: "not_installed" });
    }
    const ok = yield* startDaemonBestEffort(binary.path);
    if (!ok) {
      return yield* new LinkMcpError({ operation: "service_start", reason: "command_failed" });
    }
    return yield* readStatus();
  });

  const setEnabled = Effect.fn("LinkMcp.setEnabled")(function* (enabled: boolean) {
    if (enabled) {
      const binary = yield* resolveBinary();
      if (binary === undefined) {
        return yield* new LinkMcpError({ operation: "enable", reason: "not_installed" });
      }
      yield* registerLinkInSettings(binary.path, true);
    } else {
      const platform = yield* HostProcess.Platform;
      yield* registerLinkInSettings(managedBinaryPathFor(platform), false);
    }
    return yield* readStatus();
  });

  const refreshConnection = Effect.fn("LinkMcp.refreshConnection")(function* (address: string) {
    const binary = yield* resolveBinary();
    if (binary === undefined) {
      return yield* new LinkMcpError({ operation: "refresh_connection", reason: "not_installed" });
    }
    const current = yield* readStatus();
    if (current.daemonStatus !== "running") {
      return yield* new LinkMcpError({
        operation: "refresh_connection",
        reason: "daemon_not_running",
      });
    }
    const result = yield* runMlink(binary.path, ["refresh", address], ACTION_TIMEOUT).pipe(
      Effect.mapError(
        (cause) =>
          new LinkMcpError({ operation: "refresh_connection", reason: "command_failed", cause }),
      ),
    );
    if (result.timedOut || result.code !== 0) {
      return yield* new LinkMcpError({ operation: "refresh_connection", reason: "command_failed" });
    }
    return yield* readStatus();
  });

  const refreshAuth = Effect.fn("LinkMcp.refreshAuth")(function* (address: string) {
    const binary = yield* resolveBinary();
    if (binary === undefined) {
      return yield* new LinkMcpError({ operation: "auth_refresh", reason: "not_installed" });
    }
    const current = yield* readStatus();
    if (current.daemonStatus !== "running") {
      return yield* new LinkMcpError({ operation: "auth_refresh", reason: "daemon_not_running" });
    }
    const result = yield* runMlink(
      binary.path,
      ["auth", "refresh", address, "--link", "--json"],
      ACTION_TIMEOUT,
    ).pipe(
      Effect.mapError(
        (cause) => new LinkMcpError({ operation: "auth_refresh", reason: "command_failed", cause }),
      ),
    );
    if (result.timedOut || result.code !== 0) {
      return yield* new LinkMcpError({ operation: "auth_refresh", reason: "command_failed" });
    }
    const parsed = parseLinkAuthRefreshOutput(result.stdout);
    const status = yield* readStatus();
    return {
      status,
      ...(parsed.authUrl === undefined ? {} : { authUrl: parsed.authUrl }),
      refreshed: parsed.refreshed,
    } satisfies LinkMcpAuthRefreshResult;
  });

  return LinkMcp.of({
    status: readStatus({ autoConfigure: true }),
    autoConfigureIfDetected: autoConfigureIfDetected(),
    install,
    startService: startService(),
    setEnabled,
    refreshConnection,
    refreshAuth,
  });
});

export const layer = Layer.effect(LinkMcp, make);
