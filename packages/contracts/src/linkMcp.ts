import * as Schema from "effect/Schema";

import { NonNegativeInt, TrimmedNonEmptyString } from "./baseSchemas.ts";

/** Name used when Acvila registers Link in `ServerSettings.mcpServers`. */
export const LINK_MCP_SERVER_NAME = "link";

export const LinkMcpInstallSource = Schema.Literals(["system", "managed"]);
export type LinkMcpInstallSource = typeof LinkMcpInstallSource.Type;

export const LinkMcpDaemonStatus = Schema.Literals(["running", "stopped"]);
export type LinkMcpDaemonStatus = typeof LinkMcpDaemonStatus.Type;

export const LinkMcpAuthState = Schema.Literals([
  "connected",
  "expired",
  "unavailable",
  "pending",
  "unknown",
]);
export type LinkMcpAuthState = typeof LinkMcpAuthState.Type;

export const LinkMcpConnection = Schema.Struct({
  address: Schema.String,
  integration: Schema.String,
  label: Schema.String,
  name: Schema.String,
  owner: Schema.String,
  transport: Schema.String,
  host: Schema.optionalKey(Schema.String),
  scope: Schema.optionalKey(Schema.String),
  toolCount: NonNegativeInt,
  authState: LinkMcpAuthState,
  authMethod: Schema.optionalKey(Schema.String),
  canRefreshAuth: Schema.Boolean,
  canRefreshCatalog: Schema.Boolean,
  expiresAt: Schema.optionalKey(Schema.String),
  lastRefreshedAt: Schema.optionalKey(Schema.String),
});
export type LinkMcpConnection = typeof LinkMcpConnection.Type;

export const LinkMcpStatus = Schema.Struct({
  installed: Schema.Boolean,
  installSource: Schema.optionalKey(LinkMcpInstallSource),
  binaryPath: Schema.optionalKey(Schema.String),
  version: Schema.optionalKey(Schema.String),
  dataDir: Schema.optionalKey(Schema.String),
  daemonStatus: LinkMcpDaemonStatus,
  daemonManager: Schema.optionalKey(Schema.String),
  daemonUrl: Schema.optionalKey(Schema.String),
  enabledInAcvila: Schema.Boolean,
  configuredInAcvila: Schema.Boolean,
  autoSetupDismissed: Schema.Boolean,
  appsCount: NonNegativeInt,
  toolsCount: NonNegativeInt,
  pendingApprovals: NonNegativeInt,
  connections: Schema.Array(LinkMcpConnection),
  inspectError: Schema.optionalKey(Schema.String),
});
export type LinkMcpStatus = typeof LinkMcpStatus.Type;

export const LinkMcpStatusInput = Schema.Struct({});
export type LinkMcpStatusInput = typeof LinkMcpStatusInput.Type;

export const LinkMcpInstallInput = Schema.Struct({
  enableInAcvila: Schema.optionalKey(Schema.Boolean),
});
export type LinkMcpInstallInput = typeof LinkMcpInstallInput.Type;

export const LinkMcpServiceStartInput = Schema.Struct({});
export type LinkMcpServiceStartInput = typeof LinkMcpServiceStartInput.Type;

export const LinkMcpSetEnabledInput = Schema.Struct({
  enabled: Schema.Boolean,
});
export type LinkMcpSetEnabledInput = typeof LinkMcpSetEnabledInput.Type;

export const LinkMcpRefreshConnectionInput = Schema.Struct({
  address: TrimmedNonEmptyString,
});
export type LinkMcpRefreshConnectionInput = typeof LinkMcpRefreshConnectionInput.Type;

export const LinkMcpAuthRefreshInput = Schema.Struct({
  address: TrimmedNonEmptyString,
});
export type LinkMcpAuthRefreshInput = typeof LinkMcpAuthRefreshInput.Type;

export const LinkMcpAuthRefreshResult = Schema.Struct({
  status: LinkMcpStatus,
  authUrl: Schema.optionalKey(Schema.String),
  refreshed: Schema.Boolean,
});
export type LinkMcpAuthRefreshResult = typeof LinkMcpAuthRefreshResult.Type;

export const LinkMcpErrorOperation = Schema.Literals([
  "status",
  "install",
  "service_start",
  "enable",
  "refresh_connection",
  "auth_refresh",
]);
export type LinkMcpErrorOperation = typeof LinkMcpErrorOperation.Type;

export const LinkMcpErrorReason = Schema.Literals([
  "not_installed",
  "daemon_not_running",
  "unsupported_platform",
  "download_failed",
  "checksum_mismatch",
  "install_failed",
  "command_failed",
  "settings_locked",
  "invalid_response",
]);
export type LinkMcpErrorReason = typeof LinkMcpErrorReason.Type;

export class LinkMcpError extends Schema.TaggedError<LinkMcpError>()("LinkMcpError", {
  operation: LinkMcpErrorOperation,
  reason: LinkMcpErrorReason,
  cause: Schema.optional(Schema.Defect()),
}) {
  override get message(): string {
    switch (this.reason) {
      case "not_installed":
        return "Link (mlink) is not installed on this environment.";
      case "daemon_not_running":
        return "Link daemon is not running on this environment.";
      case "unsupported_platform":
        return "Automatic Link installation is not supported on this platform.";
      case "download_failed":
        return "Failed to download Link from GitHub Releases or npm.";
      case "checksum_mismatch":
        return "Downloaded Link archive failed SHA-256 verification.";
      case "install_failed":
        return "Failed to install Link on this environment.";
      case "settings_locked":
        return "MCP server settings are locked by policy on this environment.";
      case "invalid_response":
        return "Link returned an unexpected response.";
      case "command_failed":
        return `Link ${this.operation} failed.`;
    }
  }
}
